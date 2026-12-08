"use client";

import { useIsPhone } from "@/lib/useIsPhone";
import { useEffect, useRef, useState } from "react";
import type { Employee } from "@prisma/client";
import { Modal } from "@/components/ui/Modal";
import { Field, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { TimePicker24 } from "@/components/ui/TimePicker24";
import { Eye, EyeOff, Loader2, Camera, MapPin, CheckCircle2, ScanFace, AlertTriangle } from "lucide-react";
import { detectFaceDescriptor } from "@/lib/faceapi-client";
import { ALL_WEEKDAYS, WEEKDAY_LABELS, WEEKDAY_NAMES } from "@/lib/workDays";

function safeParseDescriptor(raw: string): number[] | null {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function EmployeeFormModal({
  open,
  onClose,
  onSaved,
  employee,
  defaultIsCourier = false,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  employee?: Employee | null;
  defaultIsCourier?: boolean;
}) {
  const isPhone = useIsPhone();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isCourier, setIsCourier] = useState(false);
  const [salaryType, setSalaryType] = useState<"monthly" | "daily" | "hourly">("monthly");
  const [salary, setSalary] = useState("");
  const [workDays, setWorkDays] = useState<number[]>(ALL_WEEKDAYS);
  const [workStartTime, setWorkStartTime] = useState("");
  const [workEndTime, setWorkEndTime] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);
  const [locationName, setLocationName] = useState("");
  const [radius, setRadius] = useState("100");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [locAccuracy, setLocAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(employee?.name ?? "");
      setPhone(employee?.phone ?? "");
      setLogin(employee?.login ?? "");
      setPassword("");
      setIsCourier(employee?.isCourier ?? defaultIsCourier);
      setSalaryType(
        employee?.salaryType === "DAILY" ? "daily" : employee?.salaryType === "HOURLY" ? "hourly" : "monthly"
      );
      setSalary(employee ? String(employee.salary) : "");
      setWorkDays(employee?.workDays?.length ? employee.workDays : ALL_WEEKDAYS);
      setWorkStartTime(employee?.workStartTime ?? "");
      setWorkEndTime(employee?.workEndTime ?? "");
      setPhotoUrl(employee?.photoUrl ?? "");
      setFaceDescriptor(employee?.faceDescriptor ? safeParseDescriptor(employee.faceDescriptor) : null);
      setLocationName(employee?.allowedLocationName ?? "");
      setRadius(employee?.allowedRadius != null ? String(employee.allowedRadius) : "100");
      setLat(employee?.allowedLat ?? null);
      setLng(employee?.allowedLng ?? null);
      setLocAccuracy(null);
      setLocError("");
      setError("");
    }
  }, [open, employee, defaultIsCourier]);

  function detectLocation() {
    if (!navigator.geolocation) {
      setLocError("Brauzer joylashuvni qo'llab-quvvatlamaydi");
      return;
    }
    setLocating(true);
    setLocError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setLocAccuracy(pos.coords.accuracy);
        setLocating(false);
      },
      () => {
        setLocError("Joylashuvga ruxsat berilmadi");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function save() {
    if (!name) {
      setError("Ismni kiriting");
      return;
    }
    if (!login) {
      setError("Login kiriting");
      return;
    }
    if (!employee && !password) {
      setError("Parol kiriting");
      return;
    }
    if (workDays.length === 0) {
      setError("Kamida bitta ish kunini tanlang");
      return;
    }
    setSaving(true);
    setError("");
    const res = await fetch(employee ? `/api/employees/${employee.id}` : "/api/employees", {
      method: employee ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        phone,
        login,
        password: password || undefined,
        isCourier,
        salary,
        salaryType: salaryType === "daily" ? "DAILY" : salaryType === "hourly" ? "HOURLY" : "MONTHLY",
        workDays,
        workStartTime: workStartTime || null,
        workEndTime: workEndTime || null,
        photoUrl,
        faceDescriptor: faceDescriptor ? JSON.stringify(faceDescriptor) : null,
        allowedLocationName: locationName,
        allowedLat: lat,
        allowedLng: lng,
        allowedRadius: radius,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Xatolik yuz berdi");
      return;
    }
    onSaved();
    onClose();
  }

  // Phones: the long form is a full-screen page with the save button pinned at the bottom.
  const saveButton = (
    <Button onClick={save} disabled={saving} className="mt-2 max-md:mt-0 max-md:h-12 max-md:w-full">
      {saving && <Loader2 size={16} className="animate-spin" />}
      {employee ? "Saqlash" : "Qo'shish"}
    </Button>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={employee ? "Xodimni tahrirlash" : "Yangi xodim qo'shish"}
      size="full"
      footer={isPhone ? saveButton : undefined}
    >
      <div className="flex flex-col gap-3">
        <Field label="Ism *">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Telefon">
          <Input
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+998 90 123 45 67"
          />
        </Field>
        <Field label="Login *">
          <Input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="login" />
        </Field>
        <Field label={employee ? "Parol (o'zgartirish uchun to'ldiring)" : "Parol *"}>
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={employee ? "••••••••" : ""}
              className="w-full pr-10"
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-0 top-0 flex h-full w-10 items-center justify-center text-muted hover:text-foreground"
              aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
              title={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Field>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={isCourier}
            onChange={(e) => setIsCourier(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Kuriyer (yetkazib beruvchi)
        </label>

        <Field label="Maosh turi">
          <div className="flex gap-2">
            {(
              [
                ["monthly", "Oylik"],
                ["daily", "Kunlik"],
                ["hourly", "Soatlik"],
              ] as [typeof salaryType, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSalaryType(key)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  salaryType === key
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border text-muted"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </Field>
        <Field
          label={
            salaryType === "daily"
              ? "Kunlik maosh (so'm)"
              : salaryType === "hourly"
                ? "Soatlik maosh (so'm)"
                : "Oylik maosh (so'm)"
          }
        >
          <Input
            type="number"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
            placeholder={
              salaryType === "daily"
                ? "Masalan: 150000 so'm/kun"
                : salaryType === "hourly"
                  ? "Masalan: 15000 so'm/soat"
                  : "Masalan: 3000000 so'm/oy"
            }
          />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-muted">Ish kunlari</legend>
          <div className="grid grid-cols-7 gap-1">
            {ALL_WEEKDAYS.map((day) => {
              const on = workDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_NAMES[day]}
                  onClick={() =>
                    setWorkDays((days) => (on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b)))
                  }
                  className={`rounded-lg border py-2 text-xs font-medium transition-colors max-md:py-3 ${
                    on ? "border-accent bg-accent-soft text-accent" : "border-border text-muted"
                  }`}
                >
                  {WEEKDAY_LABELS[day]}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-muted">
            Tanlanmagan kunlar dam olish kuni: bu kunlarda kelmasa, kelmagan kun hisoblanmaydi.
          </p>
        </fieldset>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Ish boshlanishi (ixtiyoriy)">
            <TimePicker24 value={workStartTime} onChange={setWorkStartTime} />
          </Field>
          <Field label="Ish tugashi (ixtiyoriy)">
            <TimePicker24 value={workEndTime} onChange={setWorkEndTime} />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-muted">
          Belgilansa, oylik hisoblashda xodim qachon kelib-ketganini shu jadvalga solishtirib, kech kelgan yoki
          erta ketgan vaqt uchun kunlik stavka mutanosib ravishda kamaytiriladi.
        </p>

        <PhotoCaptureField
          value={photoUrl}
          onChange={setPhotoUrl}
          descriptor={faceDescriptor}
          onDescriptor={setFaceDescriptor}
        />

        <div className="rounded-lg border border-border p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
            <MapPin size={14} /> Ruxsat etilgan joylashuv
          </p>
          <div className="flex flex-col gap-2">
            <Field label="Joylashuv nomi">
              <Input value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="Masalan: Do'kon" />
            </Field>
            <Field label="Ruxsat doirasi (metr)">
              <Input type="number" value={radius} onChange={(e) => setRadius(e.target.value)} placeholder="100" />
            </Field>
            <Button type="button" variant="secondary" size="sm" disabled={locating} onClick={detectLocation}>
              {locating && <Loader2 size={14} className="animate-spin" />}
              Joylashuvni aniqlash
            </Button>
            {lat != null && lng != null && (
              <p className="flex items-center gap-1 text-xs text-accent">
                <CheckCircle2 size={12} /> Aniqlandi
                {locAccuracy != null && <> · aniqligi ~{Math.round(locAccuracy)} metr</>}
              </p>
            )}
            {locError && <p className="text-xs text-danger">{locError}</p>}
          </div>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}
        {!isPhone && saveButton}
      </div>
    </Modal>
  );
}

function PhotoCaptureField({
  value,
  onChange,
  descriptor,
  onDescriptor,
}: {
  value: string;
  onChange: (url: string) => void;
  descriptor: number[] | null;
  onDescriptor: (descriptor: number[] | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState("");

  async function openCamera() {
    setError("");
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch {
      setError("Kameraga ruxsat berilmadi yoki kamera topilmadi");
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  async function capture() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 320;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    onChange(canvas.toDataURL("image/jpeg", 0.85));
    closeCamera();

    setError("");
    setDetecting(true);
    try {
      const result = await detectFaceDescriptor(canvas);
      onDescriptor(result);
      if (!result) setError("Yuz aniqlanmadi, Face ID ishlashi uchun qayta urinib ko'ring");
    } catch {
      onDescriptor(null);
      setError("Yuzni tahlil qilib bo'lmadi, qayta urinib ko'ring");
    }
    setDetecting(false);
  }

  return (
    <Field label="Yuz rasmi">
      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-14 w-14 rounded-lg object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-surface-muted text-muted">
            <Camera size={20} />
          </div>
        )}
        {cameraOpen ? (
          <div className="flex flex-col gap-1.5">
            <video ref={videoRef} muted playsInline className="h-20 w-28 rounded-lg bg-black object-cover" />
            <div className="flex gap-1.5">
              <Button type="button" size="sm" onClick={capture}>
                Suratga olish
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={closeCamera}>
                Bekor qilish
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" size="sm" variant="secondary" onClick={openCamera}>
            <Camera size={14} /> Kamerani ochish
          </Button>
        )}
      </div>
      {detecting && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted">
          <Loader2 size={12} className="animate-spin" /> Yuz tahlil qilinmoqda...
        </p>
      )}
      {!detecting && descriptor && (
        <p className="mt-1 flex items-center gap-1 text-xs text-accent">
          <ScanFace size={12} /> Face ID uchun yuz saqlandi
        </p>
      )}
      {!detecting && error && (
        <p className="mt-1 flex items-center gap-1 text-xs text-danger">
          <AlertTriangle size={12} /> {error}
        </p>
      )}
    </Field>
  );
}
