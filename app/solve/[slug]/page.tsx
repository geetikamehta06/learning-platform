import { notFound } from "next/navigation";
import { getProblem, toPublicProblem } from "@/lib/db";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export default async function SolvePage({ params }: Params) {
  const { slug } = await params;
  const problem = await getProblem(slug);
  if (!problem) notFound();
  return <Workspace problem={toPublicProblem(problem)} />;
}
