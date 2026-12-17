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
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <h3 className="font-medium">{t("Save your private key to question spending", "Simpan kunci pribadi untuk mempertanyakan pencairan")}</h3>
      <p className="text-sm">
        {t(
          "If a stage ever looks wrong, this key lets you object without anyone knowing it was you. It stays on this device and we cannot recover it, so save a copy. Keep it to yourself: whoever has it can object in your place.",
          "Jika suatu tahap terasa janggal, kunci ini membuat Anda bisa mengajukan keberatan tanpa ada yang tahu itu Anda. Kunci hanya ada di perangkat ini dan kami tidak bisa memulihkannya, jadi simpan salinannya. Jangan dibagikan: siapa pun yang memegangnya bisa berkeberatan atas nama Anda.",
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={download}>
          {t("Save to this device", "Simpan ke perangkat ini")}
        </Button>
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
          {copied ? t("Copied", "Tersalin") : t("Copy key", "Salin kunci")}
        </Button>
      </div>
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer">{t("Show the key", "Tampilkan kunci")}</summary>
        <code data-testid="secret" className="mt-2 block break-all rounded bg-background p-2 text-xs">
          {secret}
        </code>
      </details>
    </div>
  );
}
