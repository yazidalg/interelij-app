"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n";
import { encodeNote, type DepositNote } from "@/lib/zk";

export function SecretBackup({ note, receiptCode }: { note: DepositNote; receiptCode: string }) {
  const secret = encodeNote(note);
  const [copied, setCopied] = useState(false);
  const { t } = useLang();
  const download = () => {
    const blob = new Blob([`intereliJ donation ${receiptCode}\n${secret}\n`], { type: "text/plain" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `interelij-${receiptCode}.txt` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4">
      <h3 className="font-medium">{t("Save your secret", "Simpan rahasia Anda")}</h3>
      <p className="text-sm">
        {t(
          "This secret lets you object to a stage anonymously. It never leaves your device and we cannot recover it. Anyone who has it can object once per stage in your place, so keep it private.",
          "Rahasia ini memungkinkan Anda mengajukan keberatan anonim untuk suatu tahap. Rahasia tidak pernah keluar dari perangkat Anda dan kami tidak bisa memulihkannya. Siapa pun yang memegangnya bisa mengajukan keberatan sekali per tahap atas nama Anda, jadi jaga kerahasiaannya.",
        )}
      </p>
      <code data-testid="secret" className="break-all rounded bg-background p-2 text-xs">
        {secret}
      </code>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            navigator.clipboard.writeText(secret).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? t("Copied", "Tersalin") : t("Copy secret", "Salin rahasia")}
        </Button>
        <Button variant="outline" size="sm" onClick={download}>
          {t("Download as file", "Unduh sebagai file")}
        </Button>
      </div>
    </div>
  );
}
