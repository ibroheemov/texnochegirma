// Branch isolation check: fails if one branch can see or change another branch's data.
//
//   npx tsx scripts/check-branch-isolation.ts            database and scopedDb checks only
//   npx tsx scripts/check-branch-isolation.ts --api      also every area's API, against a running dev server
//
// It builds a throwaway store with two branches (A, the main one, and B) and one marked record of every kind in each,
// then reads each area as branch A, branch B and "all branches". Branch A must never see B's marker and the other way
// round; "all branches" sees both. The store and everything in it is deleted at the end. Set BASE_URL to test
// something other than http://localhost:3000.
import assert from "node:assert/strict";
import { SignJWT } from "jose";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env: rely on the environment.
}

const API = process.argv.includes("--api");
const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { scopedDb, BranchRequiredError } = await import("../src/lib/scope");
  const { changeStock, setStock } = await import("../src/lib/stock");
  const { wipeStoreData } = await import("../src/lib/storeWipe");

  const tag = Date.now().toString(36);
  const store = await prisma.store.create({ data: { name: `ISO ${tag}`, slug: `iso-${tag}` } });
  const other = await prisma.store.create({ data: { name: `ISO ${tag} other`, slug: `iso-${tag}-other` } });
  let failures = 0;
  const check = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`  ok    ${label}`);
    } catch (error) {
      failures++;
      console.log(`  FAIL  ${label}\n        ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    }
  };

  try {
    const a = await prisma.branch.create({ data: { storeId: store.id, name: "A", isMain: true } });
    const b = await prisma.branch.create({ data: { storeId: store.id, name: "B" } });
    const x = await prisma.branch.create({ data: { storeId: other.id, name: "X", isMain: true } });

    // ---------------------------------------------------------------- database and scopedDb
    console.log("Database and scopedDb");
    const dbA = scopedDb({ storeId: store.id, branchId: a.id });
    const dbB = scopedDb({ storeId: store.id, branchId: b.id });
    const dbAll = scopedDb({ storeId: store.id, branchId: null });
    const dbX = scopedDb({ storeId: other.id, branchId: x.id });
    await dbA.ledgerEntry.create({ data: { storeId: store.id, branchId: a.id, direction: "IN", amount: 100 } });
    await dbB.ledgerEntry.create({ data: { storeId: store.id, branchId: b.id, direction: "IN", amount: 7 } });
    await dbX.ledgerEntry.create({ data: { storeId: other.id, branchId: x.id, direction: "IN", amount: 1 } });

    await check("a branch reads only its own rows", async () => {
      assert.equal((await dbA.ledgerEntry.findMany()).length, 1);
      assert.equal((await dbB.ledgerEntry.aggregate({ _sum: { amount: true } }))._sum.amount, 7);
    });
    await check("all branches sees the store, not other stores", async () => {
      assert.equal(await dbAll.ledgerEntry.count(), 2);
      assert.equal(await dbA.ledgerEntry.count({ where: { storeId: other.id } }), 0);
    });
    await check("updates and deletes can't reach another branch", async () => {
      const row = await prisma.ledgerEntry.findFirstOrThrow({ where: { branchId: b.id } });
      await assert.rejects(dbA.ledgerEntry.update({ where: { id: row.id }, data: { amount: 0 } }));
      assert.equal((await dbA.ledgerEntry.deleteMany({ where: { id: row.id } })).count, 0);
    });
    await check("writes into another branch or store, or from all branches, are refused", async () => {
      await assert.rejects(dbA.ledgerEntry.create({ data: { storeId: store.id, branchId: b.id, direction: "IN", amount: 1 } }));
      await assert.rejects(dbA.ledgerEntry.create({ data: { storeId: other.id, branchId: a.id, direction: "IN", amount: 1 } }));
      await assert.rejects(
        dbAll.ledgerEntry.create({ data: { storeId: store.id, branchId: a.id, direction: "IN", amount: 1 } }),
        BranchRequiredError
      );
    });
    await check("a branch record without a branch is rejected by the database", async () => {
      await assert.rejects(prisma.$executeRawUnsafe(
        `INSERT INTO "Sale" ("id", "storeId", "total", "paymentMethod") VALUES ('iso_${tag}', '${store.id}', 1, 'CASH')`
      ));
    });

    const product = await prisma.product.create({ data: { storeId: store.id, name: `ISO PRODUCT ${tag}`, sku: `ISO-${tag}`, price: 10, costPrice: 4 } });
    await check("the catalog is shared by the store's branches only", async () => {
      assert.ok(await dbB.product.findUnique({ where: { id: product.id } }));
      assert.equal(await dbX.product.findUnique({ where: { id: product.id } }), null);
    });
    await check("stock is per branch and Product.stock is the total", async () => {
      await changeStock(prisma, { productId: product.id, branchId: a.id, delta: 9 });
      await changeStock(prisma, { productId: product.id, branchId: b.id, delta: 7 });
      await setStock(prisma, { productId: product.id, branchId: a.id, qty: 5 });
      assert.equal((await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).stock, 12);
      assert.equal((await dbA.branchStock.findFirstOrThrow({ where: { productId: product.id } })).qty, 5);
      assert.equal(await dbAll.branchStock.count({ where: { productId: product.id } }), 2);
      assert.equal(await dbX.branchStock.count({ where: { productId: product.id } }), 0);
    });

    if (!API) {
      console.log("\n(Run with --api against a running dev server to check every area's API too.)");
    } else {
      await apiChecks({ prisma, store, a, b, product, tag, check });
    }
  } finally {
    // Children first: several relations have no ON DELETE CASCADE.
    for (const s of [store, other]) {
      await wipeStoreData(s.id);
      await prisma.stockTransfer.deleteMany({ where: { storeId: s.id } });
      await prisma.saleDraft.deleteMany({ where: { storeId: s.id } });
      await prisma.store.delete({ where: { id: s.id } });
    }
    await prisma.$disconnect();
  }

  console.log(failures ? `\nBranch isolation: ${failures} check(s) FAILED` : "\nBranch isolation: all checks passed");
  process.exit(failures ? 1 : 0);
}

type Ctx = {
  prisma: typeof import("../src/lib/prisma").prisma;
  store: { id: string };
  a: { id: string };
  b: { id: string };
  product: { id: string; name: string };
  tag: string;
  check: (label: string, fn: () => Promise<void>) => Promise<void>;
};

async function apiChecks({ prisma, store, a, b, product, tag, check }: Ctx) {
  console.log(`\nAPI (${BASE_URL})`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const admin = await prisma.user.create({
    data: { storeId: store.id, name: "ISO admin", login: `iso_admin_${tag}`, password: "-", role: "ADMIN" },
  });
  const supplier = await prisma.supplier.create({ data: { storeId: store.id, name: `ISO supplier ${tag}` } });
  const customer = await prisma.customer.create({ data: { storeId: store.id, name: `ISO customer ${tag}` } });

  // One marked record of every per-branch kind in each branch. Markers: ISOA<tag> and ISOB<tag>.
  const ids: Record<"A" | "B", Record<string, string>> = { A: {}, B: {} };
  for (const [key, branch, amount] of [["A", a, 1111], ["B", b, 2222]] as const) {
    const m = `ISO${key}${tag}`;
    const employee = await prisma.employee.create({
      data: { storeId: store.id, branchId: branch.id, name: `${m} employee`, login: `${m.toLowerCase()}_emp`, isCourier: true, salary: 1000 },
    });
    await prisma.attendance.create({ data: { employeeId: employee.id, date: today, status: "PRESENT", checkIn: new Date() } });
    const sale = await prisma.sale.create({
      data: {
        storeId: store.id,
        branchId: branch.id,
        soldById: employee.id,
        total: amount,
        profit: amount - 4,
        paymentMethod: "CASH",
        cashAmount: amount,
        items: { create: { productId: product.id, name: `${m} sold item`, qty: 1, price: amount, costPrice: 4 } },
      },
    });
    await prisma.ledgerEntry.create({ data: { storeId: store.id, branchId: branch.id, saleId: sale.id, direction: "IN", amount } });
    const manual = await prisma.ledgerEntry.create({
      data: { storeId: store.id, branchId: branch.id, direction: "IN", amount: amount / 101, note: `${m} manual` },
    });
    await prisma.thirdPartySettlement.create({
      data: { storeId: store.id, branchId: branch.id, saleId: sale.id, methodName: `${m} company`, amount: 5, expectedDate: today },
    });
    const handover = await prisma.cashHandover.create({
      data: { storeId: store.id, branchId: branch.id, handedOverBy: `${m} cashier`, receivedBy: "Admin", cashAmount: 1, totalAmount: 1 },
    });
    await prisma.goodsReceipt.create({
      data: { storeId: store.id, branchId: branch.id, supplierId: supplier.id, productName: `${m} received`, qty: 1, totalCost: amount, paymentMethod: "CREDIT" },
    });
    await prisma.supplierPayment.create({ data: { storeId: store.id, branchId: branch.id, supplierId: supplier.id, amount: 1, note: `${m} paid` } });
    const layaway = await prisma.layawayOrder.create({
      data: { storeId: store.id, branchId: branch.id, customerId: customer.id, productName: `${m} layaway`, totalCost: amount },
    });
    const debt = await prisma.debtEntry.create({
      data: { storeId: store.id, branchId: branch.id, debtorName: `${m} debtor`, item: "item", totalAmount: amount, dueDate: today },
    });
    await prisma.salaryPayment.create({ data: { storeId: store.id, branchId: branch.id, employeeId: employee.id, amount: 1, forMonth: new Date().toISOString().slice(0, 7), note: `${m} salary` } });
    const order = await prisma.onlineOrder.create({
      data: { storeId: store.id, branchId: branch.id, customerName: `${m} buyer`, customerPhone: "+998900000000", items: [], total: amount },
    });
    const draft = await prisma.saleDraft.create({
      data: { storeId: store.id, branchId: branch.id, items: [], createdById: admin.id, createdByName: `${m} drafter` },
    });
    Object.assign(ids[key], { employee: employee.id, sale: sale.id, ledger: manual.id, handover: handover.id, layaway: layaway.id, debt: debt.id, order: order.id, draft: draft.id });
  }
  await prisma.stockTransfer.create({
    data: {
      storeId: store.id, fromBranchId: a.id, toBranchId: b.id, createdById: admin.id, createdByName: "ISO admin",
      note: `ISOT${tag}`, items: { create: { productId: product.id, name: product.name, qty: 1 } },
    },
  });

  const secret = new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-secret-change-me");
  const token = await new SignJWT({ userId: admin.id, storeId: store.id, role: "ADMIN" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret);
  const call = async (branch: string, path: string, init: RequestInit = {}) => {
    const res = await fetch(BASE_URL + path, {
      ...init,
      redirect: "manual",
      headers: { "Content-Type": "application/json", Cookie: `savdo_session=${token}; savdo_branch=${branch}`, ...init.headers },
    });
    return { status: res.status, text: await res.text() };
  };

  const markerA = `ISOA${tag}`;
  const markerB = `ISOB${tag}`;
  const reads = [
    "/api/sales?period=all",
    "/api/sale-drafts",
    "/api/ledger?period=all",
    "/api/handovers",
    "/api/finance/breakdown?direction=IN&period=all",
    "/api/finance/settlements?period=all",
    "/api/finance/sellers?period=all",
    "/api/goods-receipts",
    `/api/suppliers/${supplier.id}/receipts?period=all`,
    "/api/layaway",
    "/api/employees",
    "/api/payroll?period=all",
    "/api/couriers",
    "/api/orders?period=all",
  ];
  for (const path of reads) {
    await check(`${path}: each branch sees only its own`, async () => {
      for (const [branch, own, foreign] of [[a.id, markerA, markerB], [b.id, markerB, markerA]]) {
        const res = await call(branch, path);
        assert.equal(res.status, 200, `status ${res.status}`);
        assert.ok(res.text.includes(own), `branch ${branch === a.id ? "A" : "B"} doesn't see its own record`);
        assert.ok(!res.text.includes(foreign), `branch ${branch === a.id ? "A" : "B"} sees the other branch's record`);
      }
      const all = await call("all", path);
      assert.ok(all.text.includes(markerA) && all.text.includes(markerB), "all branches doesn't see both");
    });
  }

  await check("numbers: stock, sales totals and the finance report are per branch", async () => {
    const stock = async (branch: string) =>
      (JSON.parse((await call(branch, `/api/products?q=${encodeURIComponent(product.name)}`)).text).products as { stock: number }[])[0].stock;
    assert.deepEqual([await stock(a.id), await stock(b.id), await stock("all")], [5, 7, 12]);
    const sold = async (branch: string) => JSON.parse((await call(branch, "/api/sales/summary?period=all")).text).totalSales;
    assert.deepEqual([await sold(a.id), await sold(b.id), await sold("all")], [1111, 2222, 3333]);
    const revenue = async (branch: string) => JSON.parse((await call(branch, "/api/finance/report?period=all")).text).revenue;
    assert.deepEqual([await revenue(a.id), await revenue(b.id)], [1111, 2222]);
    const supplierDebt = async (branch: string) => JSON.parse((await call(branch, `/api/suppliers/${supplier.id}/debt`)).text).debtTotal;
    assert.deepEqual([await supplierDebt(a.id), await supplierDebt(b.id), await supplierDebt("all")], [1111, 2222, 3333]);
  });

  await check("stock transfers are seen by both branches involved", async () => {
    for (const branch of [a.id, b.id]) assert.ok((await call(branch, "/api/stock-transfers")).text.includes(`ISOT${tag}`));
  });

  // Branch A trying to change branch B's records: every call must find nothing.
  const B = ids.B;
  const writes: [string, string, unknown?][] = [
    ["POST", `/api/sales/${B.sale}/cancel`],
    ["PATCH", `/api/sale-drafts/${B.draft}`, { resume: true }],
    ["PATCH", `/api/ledger/${B.ledger}`, { amount: 1 }],
    ["PATCH", `/api/handovers/${B.handover}`, { status: "APPROVED" }],
    ["POST", `/api/layaway/${B.layaway}/pay`, { amount: 1 }],
    ["POST", `/api/layaway/${B.layaway}/cancel`],
    ["POST", `/api/debt-book/${B.debt}/pay`, { amount: 1 }],
    ["POST", `/api/debt-book/${B.debt}/cancel`],
    ["PATCH", `/api/employees/${B.employee}`, { name: "changed" }],
    ["POST", "/api/payroll/pay", { employeeId: B.employee, amount: 1 }],
    ["PATCH", `/api/orders/${B.order}`, { status: "CONFIRMED" }],
  ];
  for (const [method, path, body] of writes) {
    await check(`${method} ${path.replace(/[a-z0-9]{20,}/g, "<B>")} from branch A: not found`, async () => {
      const res = await call(a.id, path, { method, body: body ? JSON.stringify(body) : undefined });
      assert.equal(res.status, 404, `status ${res.status}: ${res.text.slice(0, 120)}`);
    });
  }

  await check("saving from all branches asks for a branch", async () => {
    for (const [path, body] of [
      ["/api/sales", { items: [{ productId: product.id, qty: 1 }], paymentMethod: "CASH", cashAmount: 10 }],
      ["/api/ledger", { direction: "IN", amount: 1 }],
      ["/api/debt-book", { debtorName: "x", item: "y", totalAmount: 1, dueDate: "2030-01-01" }],
    ] as const) {
      const res = await call("all", path, { method: "POST", body: JSON.stringify(body) });
      assert.equal(res.status, 400, `${path}: status ${res.status}`);
    }
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
