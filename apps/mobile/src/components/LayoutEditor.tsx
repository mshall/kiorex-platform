import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Card, Row, T } from "@/components/ui";
import type { HomeLayout } from "@/lib/homeLayout";

/** Plain buttons instead of drag and drop, so it works with a screen reader and a keyboard. */
export function LayoutEditor({ layout, nameOf }: { layout: HomeLayout; nameOf: (id: string) => string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!open) return <Button small variant="secondary" testID="layout-open" title={t("homeLayout.open")} onPress={() => setOpen(true)} />;
  return (
    <Card testID="layout-editor" style={{ gap: 12 }}>
      <T variant="h2" accessibilityRole="header">{t("homeLayout.open")}</T>
      <T variant="caption" muted>{t("homeLayout.hint")}</T>
      {layout.items.map((x, i) => (
        <View key={x.id} testID={`layout-row-${x.id}`} style={{ gap: 6 }}>
          <T weight="medium" muted={x.hidden}>{nameOf(x.id)}{x.hidden ? ` · ${t("homeLayout.hidden")}` : ""}</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            <Button small variant="secondary" testID={`layout-up-${x.id}`} title={t("homeLayout.up")} accessibilityLabel={t("homeLayout.upLabel", { name: nameOf(x.id) })} disabled={i === 0} onPress={() => layout.up(x.id)} />
            <Button small variant="secondary" testID={`layout-down-${x.id}`} title={t("homeLayout.down")} accessibilityLabel={t("homeLayout.downLabel", { name: nameOf(x.id) })} disabled={i === layout.items.length - 1} onPress={() => layout.down(x.id)} />
            {x.mandatory ? null : <Button small variant="secondary" testID={`layout-toggle-${x.id}`} title={t(x.hidden ? "homeLayout.show" : "homeLayout.hide")} accessibilityLabel={t(x.hidden ? "homeLayout.showLabel" : "homeLayout.hideLabel", { name: nameOf(x.id) })} onPress={() => layout.toggle(x.id)} />}
          </Row>
        </View>
      ))}
      <Button small variant="secondary" testID="layout-restore" title={t("homeLayout.restore")} onPress={layout.restore} />
      <Button small testID="layout-done" title={t("homeLayout.done")} onPress={() => setOpen(false)} />
    </Card>
  );
}
