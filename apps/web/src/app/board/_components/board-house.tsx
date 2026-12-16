"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type SubmitEvent } from "react";
import { Icon } from "@/components/proto/icon";
import { InfoTip } from "@/components/proto/info-tip";
import { shortId } from "@/lib/config";
import { api, friendlyError } from "@/lib/errors";
import { HOUSE_LIMITS, type HouseLinkKey } from "@/lib/house";
import { fmtDate, useLang } from "@/lib/i18n";
import { faith } from "@/lib/program";
import type { HouseView } from "@/lib/server/houses";

// Board page where stewards edit their house of worship's public profile (/houses/[id]). One steward can save:
// nothing here moves money. Faith, city and the board come from the programs and are shown locked.

const LINK_FIELDS: { key: HouseLinkKey; en: string; id: string; ph: string; type?: string }[] = [
  { key: "maps", en: "Location (Google Maps link)", id: "Lokasi (link Google Maps)", ph: "https://maps.app.goo.gl/…", type: "url" },
  { key: "whatsapp", en: "WhatsApp", id: "WhatsApp", ph: "0812 3456 7890", type: "tel" },
  { key: "phone", en: "Phone", id: "Telepon", ph: "0551 21234", type: "tel" },
  { key: "email", en: "Email", id: "Email", ph: "sekretariat@contoh.id", type: "email" },
  { key: "website", en: "Website", id: "Website", ph: "contoh.id" },
  { key: "instagram", en: "Instagram", id: "Instagram", ph: "@namaakun" },
  { key: "facebook", en: "Facebook", id: "Facebook", ph: "facebook.com/namahalaman" },
  { key: "youtube", en: "YouTube", id: "YouTube", ph: "@namakanal" },
  { key: "tiktok", en: "TikTok", id: "TikTok", ph: "@namaakun" },
];

export function BoardHouse({ house }: { house: HouseView | null }) {
  const router = useRouter();
  const { t, locale } = useLang();
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (!house) {
    return (
      <>
        <div className="page-head">
          <p className="eyebrow">{t("House profile", "Profil rumah ibadah")}</p>
          <h1>{t("No house of worship yet", "Belum ada rumah ibadah")}</h1>
          <p className="lead">{t("Register your first program; its house of worship gets a public profile here.", "Daftarkan program pertama; rumah ibadahnya mendapat profil publik di sini.")}</p>
        </div>
        <Link className="btn btn-primary" href="/programs/new">
          <Icon name="plus" />
          {t("New program", "Program baru")}
        </Link>
      </>
    );
  }

  const p = house.profile;
  const f = faith(house.worshipType);
  const shownPhoto = preview ?? (removePhoto ? null : (p?.photo?.url ?? null));

  async function save(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const form = new FormData(e.currentTarget);
    if (photo) form.set("photo", photo);
    if (removePhoto && !photo) form.set("removePhoto", "1");
    try {
      await api(`/api/houses/${house!.id}`, { method: "POST", body: form });
      setPhoto(null);
      setRemovePhoto(false);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head row">
        <div>
          <p className="eyebrow">{t("House profile", "Profil rumah ibadah")}</p>
          <h1>{house.name}</h1>
          <p className="lead">
            {t("What donors see about your house of worship.", "Yang dilihat donatur tentang rumah ibadah Anda.")}
            <InfoTip label={t("More about this", "Penjelasan")}>
              {t(
                "Any one of the 3 stewards can edit this page: it changes no money. Write the office's contacts, not your own: this page is public.",
                "Satu dari 3 pengurus sudah bisa mengubah halaman ini, karena tidak ada uang yang berpindah. Tulis kontak sekretariat, bukan kontak pribadi: halaman ini publik.",
              )}
            </InfoTip>
          </p>
        </div>
        <div className="head-actions">
          <Link className="btn btn-quiet" href={`/houses/${house.id}`} target="_blank">
            <Icon name="external" />
            {t("See the public page", "Lihat halaman publik")}
          </Link>
        </div>
      </div>

      {!house.canSave && (
        <p className="form-err" role="status">
          {t(
            "Saving waits for a database update (migration 20261216000001_houses.sql). The public page already shows what your programs say.",
            "Penyimpanan menunggu pembaruan database (migration 20261216000001_houses.sql). Halaman publik sudah menampilkan data dari program Anda.",
          )}
        </p>
      )}

      <form className="panel profile-form" onSubmit={save} onChange={() => setSaved(false)} key={p?.updatedAt ?? "new"}>
        <h2 className="form-h">{t("About the house of worship", "Tentang rumah ibadah")}</h2>
        <dl className="house-locked">
          <div>
            <dt>{t("Type", "Jenis")}</dt>
            <dd>
              {f.label} · {t(f.en, f.id)}
            </dd>
          </div>
          <div>
            <dt>{t("City", "Kota")}</dt>
            <dd>{house.city}</dd>
          </div>
          <div>
            <dt>{t("Board", "Dewan")}</dt>
            <dd className="mono">{house.stewards.map(shortId).join(", ")}</dd>
          </div>
        </dl>
        <p className="hint">{t("Type, city and board are fixed by your programs.", "Jenis, kota dan dewan mengikuti program Anda.")}</p>

        <label className="lbl" htmlFor="hp-name">
          {t("Name", "Nama")}
        </label>
        <input id="hp-name" className="field" name="name" required minLength={3} maxLength={HOUSE_LIMITS.name} defaultValue={house.name} disabled={busy} />

        <label className="lbl" htmlFor="hp-address">
          {t("Address", "Alamat")}
        </label>
        <input
          id="hp-address"
          className="field"
          name="address"
          maxLength={HOUSE_LIMITS.address}
          defaultValue={p?.address ?? ""}
          placeholder={t("Street, number, district", "Jalan, nomor, kelurahan")}
          disabled={busy}
        />

        <label className="lbl" htmlFor="hp-about">
          {t("About", "Tentang")}
        </label>
        <textarea
          id="hp-about"
          className="field"
          name="about"
          rows={5}
          maxLength={HOUSE_LIMITS.about}
          defaultValue={p?.about ?? ""}
          placeholder={t("History, activities, prayer times…", "Sejarah, kegiatan, jadwal ibadah…")}
          disabled={busy}
        />

        <p className="lbl">{t("Cover photo", "Foto sampul")}</p>
        <div className="house-photo">
          {shownPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview or steward upload
            <img src={shownPhoto} alt="" />
          ) : (
            <span>{t("No photo yet", "Belum ada foto")}</span>
          )}
        </div>
        <div className="stage-actions">
          <label className="btn btn-quiet btn-sm">
            <Icon name="plus" />
            {shownPhoto ? t("Change photo", "Ganti foto") : t("Add photo", "Tambah foto")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                if (file && file.size > 5 * 1024 * 1024) setError(t("The photo must be 5 MB or smaller.", "Foto maksimal 5 MB."));
                else {
                  setPhoto(file);
                  setRemovePhoto(false);
                  setSaved(false);
                }
                e.target.value = "";
              }}
            />
          </label>
          {shownPhoto && (
            <button
              className="btn btn-quiet btn-sm"
              type="button"
              disabled={busy}
              onClick={() => {
                setPhoto(null);
                setRemovePhoto(!!p?.photo);
                setSaved(false);
              }}
            >
              {t("Remove photo", "Hapus foto")}
            </button>
          )}
        </div>

        <h2 className="form-h">{t("Location and contacts", "Lokasi dan kontak")}</h2>
        <p className="hint">
          {t(
            "All optional. Donors see a button only for what you fill in. Without a map link, the address opens in Google Maps.",
            "Semua opsional. Donatur hanya melihat tombol untuk yang Anda isi. Tanpa link peta, alamat dibuka di Google Maps.",
          )}
        </p>
        <div className="house-contacts">
          {LINK_FIELDS.map((l) => (
            <div key={l.key}>
              <label className="lbl" htmlFor={`hp-${l.key}`}>
                {t(l.en, l.id)}
              </label>
              <input
                id={`hp-${l.key}`}
                className="field"
                name={l.key}
                type={l.type === "email" ? "email" : l.type === "tel" ? "tel" : "text"}
                inputMode={l.type === "url" ? "url" : undefined}
                defaultValue={p?.links[l.key] ?? ""}
                placeholder={l.ph}
                autoComplete="off"
                disabled={busy}
              />
            </div>
          ))}
        </div>

        {error && <p className="form-err">{error}</p>}
        <div className="copy-row end">
          {saved && (
            <span className="hint">
              {t("Saved. ", "Tersimpan. ")}
              <Link href={`/houses/${house.id}`} target="_blank">
                {t("See it", "Lihat")}
              </Link>
            </span>
          )}
          {p && !saved && (
            <span className="hint">
              {t(`Last saved ${fmtDate(p.updatedAt, locale)}`, `Terakhir disimpan ${fmtDate(p.updatedAt, locale)}`)}
            </span>
          )}
          <button className="btn btn-primary" type="submit" disabled={busy || !house.canSave}>
            {busy ? t("Saving…", "Menyimpan…") : t("Save", "Simpan")}
          </button>
        </div>
      </form>
    </>
  );
}
