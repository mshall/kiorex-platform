import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useProActions, useReceivedReviews, type ReceivedReview } from "@/api/professional";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { Loaded, Nothing, Section } from "./shared";

type Kind = "HOSPITAL" | "TRAVEL_AGENCY";

function Row({ review, type, id }: { review: ReceivedReview; type: Kind; id: string }) {
  const { t, i18n } = useTranslation();
  const { replyReview } = useProActions();
  const [text, setText] = useState(review.reply?.text ?? "");
  return (
    <li className="space-y-2 py-3">
      <p className="font-medium">{review.overall}/5 · {review.author} · {formatDate(review.createdAt, i18n.language)}</p>
      {review.comment && <p>{review.comment}</p>}
      <textarea className="w-full rounded-md border border-input bg-card p-2" rows={2} maxLength={1000} aria-label={t("pro.reviews.reply")} value={text} onChange={(e) => setText(e.target.value)} />
      <Button size="sm" disabled={!text.trim() || replyReview.isPending} onClick={() => replyReview.mutate({ type, ref: id, id: review.id, text })}>{t("pro.reviews.send")}</Button>
      {replyReview.isError && <p role="alert" className="text-destructive">{t("pro.reviews.failed")}</p>}
    </li>
  );
}

export function ProviderReviews({ type, id }: { type: Kind; id: string }) {
  const { t } = useTranslation();
  const q = useReceivedReviews(type, id);
  // reviews are behind their own flag: show nothing rather than an error while it is off
  if (q.isError) return null;
  return (
    <Section title={t("pro.reviews.title")} testId="pro-reviews">
      <Loaded q={q}>{(r) => (r.items.length === 0 ? <Nothing /> : <ul className="divide-y divide-border text-sm">{r.items.map((x) => <Row key={x.id} review={x} type={type} id={id} />)}</ul>)}</Loaded>
    </Section>
  );
}
