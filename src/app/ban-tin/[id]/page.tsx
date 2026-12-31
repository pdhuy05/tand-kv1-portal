import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import BulletinCard from "@/models/BulletinCard";
import BulletinCategory from "@/models/BulletinCategory";

export const dynamic = "force-dynamic";

type Att = { url: string; name?: string; caption?: string; type?: string };
type Doc = { _id: unknown; title: string; caption?: string; imageUrl?: string; linkUrl?: string; categoryKey: string; attachments?: Att[]; createdAt?: Date };

const visible = () => ({ active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] });

export default async function BulletinDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  await connectDB();
  const card = await BulletinCard.findOne({ _id: id, ...visible() }).lean<Doc | null>();
  if (!card) notFound();
  const cat = await BulletinCategory.findOne({ key: card.categoryKey, active: true }).lean<{ label: string } | null>();
  if (!cat) notFound();
  const others = await BulletinCard.find({ categoryKey: card.categoryKey, _id: { $ne: id }, ...visible() }).sort({ order: 1, createdAt: -1 }).limit(5).select("title").lean<{ _id: unknown; title: string }[]>();

  const atts: Att[] = [...(card.attachments || [])];
  if (card.imageUrl && !atts.some((a) => a.url === card.imageUrl)) atts.unshift({ url: card.imageUrl, type: "image" });

  return (
    <main className="min-h-screen bg-paper px-4 py-6 text-ink">
      <article className="mx-auto max-w-3xl">
        <Link href="/ban-tin" className="text-sm font-semibold underline underline-offset-4">Về trang bản tin</Link>
        <h1 className="mt-6 font-serif text-3xl font-black leading-tight sm:text-4xl">{card.title}</h1>
        <p className="mt-3 border-b border-ink pb-3 text-sm opacity-70">
          {cat.label}{card.createdAt && `, đăng ngày ${new Date(card.createdAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`}
        </p>
        {card.caption && <p className="mt-5 whitespace-pre-line text-lg leading-relaxed">{card.caption}</p>}

        {atts.map((a, i) => {
          const url = mediaUrl(a.url);
          const name = a.name || `Tệp đính kèm ${i + 1}`;
          return (
            <figure key={i} className="mt-6">
              {a.type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={a.caption || card.title} className="w-full rounded-lg" />
              ) : a.type === "video" ? (
                <video src={url} controls playsInline className="w-full rounded-lg bg-black" />
              ) : a.type === "pdf" ? (
                <>
                  <iframe src={url} title={name} className="h-[80vh] w-full rounded-lg border border-ink" />
                  <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm underline">Mở {name}</a>
                </>
              ) : (
                <a href={url} download className="block rounded-lg border border-ink p-4 font-semibold">Tải {name}</a>
              )}
              {a.caption && <figcaption className="mt-2 text-sm opacity-70">{a.caption}</figcaption>}
            </figure>
          );
        })}

        {card.linkUrl && /^(https?:\/\/|\/)/i.test(card.linkUrl) && (
          <a href={card.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block bg-ink px-4 py-2 font-semibold text-paper">Xem bài gốc</a>
        )}

        {others.length > 0 && (
          <nav className="mt-10 border-t border-ink pt-4" aria-label="Tin cùng danh mục">
            <h2 className="font-serif text-xl font-black">Tin cùng danh mục</h2>
            <ul className="mt-2 divide-y divide-neutral-300">
              {others.map((o) => (
                <li key={String(o._id)}><Link href={`/ban-tin/${String(o._id)}`} className="block py-3 hover:underline">{o.title}</Link></li>
              ))}
            </ul>
          </nav>
        )}
      </article>
    </main>
  );
}