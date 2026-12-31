"use client";

import { useState } from "react";
import Link from "next/link";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/companies", label: "Companies" },
  { href: "/recall", label: "Recall" },
  { href: "/concepts", label: "Concepts" },
  { href: "/clinic", label: "Clinic" },
];

export default function Header() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-20 border-b border-zinc-200 bg-background/80 backdrop-blur dark:border-zinc-800">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Link
          href="/"
          className="text-sm font-semibold tracking-tight hover:opacity-80"
        >
          Socratic Coding Coach
        </Link>
        <div className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:underline dark:hover:text-zinc-400"
            >
              {link.label}
            </Link>
          ))}
        </div>
        <button
          onClick={() => setOpen(!open)}
          className="md:hidden p-2"
          aria-controls="nav-links"
        >
          ☰
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-10 bg-black/60 backdrop-blur sm:inset-0 sm:static">
          <div className="flex flex-col h-screen p-6 gap-6">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-lg font-medium text-zinc-200 dark:text-zinc-300 hover:underline dark:hover:text-zinc-400"
              >
                {link.label}
              </Link>
            ))}
            <button
              onClick={() => setOpen(false)}
              className="mt-auto rounded border border-zinc-600 px-4 py-2 text-zinc-300 dark:text-zinc-600"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}