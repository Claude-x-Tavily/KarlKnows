import { findDrive, decodeDrive } from "@/lib/drives";
import DrivePage from "./DrivePage";

// Public, shareable drive page. Anyone with the link can open it and back the drive with Karl Coins (demo currency).
export async function generateMetadata({ params, searchParams }) {
  const { id } = await params; const sp = await searchParams;
  const d = findDrive(id) || (sp?.d ? decodeDrive(sp.d) : null);
  if (!d) return { title: "Help drive · Karl Knows" };
  const title = `${d.title} · ${d.org || "Karl Knows"}`;
  const description = `${d.verified ? "Verified organizer " : ""}${d.organizer}: ${String(d.story || "").slice(0, 150)}`;
  return { title, description, openGraph: { title, description, images: ["/icons/icon-512.png"], type: "website" }, twitter: { card: "summary", title, description } };
}

export default async function Page({ params, searchParams }) {
  const { id } = await params; const sp = await searchParams;
  return <DrivePage id={id} encoded={sp?.d || null} />;
}
