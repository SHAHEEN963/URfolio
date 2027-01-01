import { redirect } from "next/navigation";
import { getSessionEmail } from "@/lib/auth/admin";
import { logout } from "@/lib/auth/actions";
import { getContent, isWritable } from "@/lib/content/store";
import { Editor } from "./_components/Editor";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const email = await getSessionEmail();
  if (!email) redirect("/dashboard/login");

  // Never open the editor on fallback content: saving it would replace the
  // real content that just couldn't be read.
  const content = await getContent().catch((error: unknown) => {
    console.error("Dashboard could not load saved content:", error);
    return null;
  });
  const writable = isWritable();
  const storageNotice =
    "Changes here won't be saved: this deployment has no writable storage configured yet. Add a public Vercel Blob store and connect it to this project (see README), then redeploy.";

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-6">
        <div>
          <h1 className="text-h2 text-fg">Dashboard</h1>
          <p className="text-small text-fg-muted mt-1">Signed in as {email}</p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-full border border-[var(--line)] px-5 py-2.5 text-sm text-fg hover:border-caramel hover:text-caramel"
          >
            Log out
          </button>
        </form>
      </header>

      {content ? (
        <Editor initialContent={content} writable={writable} storageNotice={storageNotice} />
      ) : (
        <p role="alert" className="rounded-[var(--radius-sm)] border border-mauve/40 bg-mauve/10 p-4 text-sm leading-relaxed text-fg">
          Your saved content couldn&apos;t be loaded, so editing is off to keep it from being overwritten. Reload the page
          to try again.
        </p>
      )}
    </div>
  );
}
