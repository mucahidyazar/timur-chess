import { useTranslations } from "next-intl";
import { Doc } from "../../ui/Doc.tsx";
export default function NotFound() { const t = useTranslations(); return <Doc title={t("missing.title")}><p>{t("missing.text")}</p></Doc>; }
