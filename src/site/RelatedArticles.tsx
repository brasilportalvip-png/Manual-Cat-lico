import React from "react";
import type { BlogPost } from "../types";

// "Leia também": até 3 artigos relacionados (mesma categoria e palavras-chave
// em comum primeiro). Ajuda o leitor a continuar no site e o Google a
// entender a ligação entre os artigos.

function words(text: string): Set<string> {
  return new Set(
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4)
  );
}

export function pickRelatedPosts(current: BlogPost, all: BlogPost[], max = 3): BlogPost[] {
  const base = words([current.title, current.primaryKeyword || "", ...(current.secondaryKeywords || [])].join(" "));
  return all
    .filter((post) => post.id !== current.id && post.slug && post.slug !== current.slug)
    .map((post) => {
      const other = words([post.title, post.primaryKeyword || "", ...(post.secondaryKeywords || [])].join(" "));
      let shared = 0;
      for (const w of other) if (base.has(w)) shared++;
      return { post, score: shared * 2 + (post.category === current.category ? 3 : 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((item) => item.post);
}

export default function RelatedArticles({
  current,
  posts,
  onOpen,
}: {
  current: BlogPost;
  posts: BlogPost[];
  onOpen: (post: BlogPost) => void;
}) {
  const related = pickRelatedPosts(current, posts);
  if (!related.length) return null;
  return (
    <nav className="mt-8" aria-label="Leia também" id="related-articles">
      <h4 className="font-serif text-lg font-bold text-nature-heading mb-3">Leia também</h4>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {related.map((post) => (
          <a
            key={post.id}
            href={`/artigos/${encodeURIComponent(post.slug || "")}`}
            onClick={(event) => {
              event.preventDefault();
              onOpen(post);
            }}
            className="mc-shine block border border-nature-border rounded-xl overflow-hidden bg-white dark:bg-stone-900 hover:border-nature-primary transition-colors"
          >
            {post.imageUrl && (
              <img
                src={post.imageUrl}
                alt={post.imageAlt || post.title}
                width={640}
                height={360}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full aspect-video object-cover"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            )}
            <span className="block p-3">
              <span className="block text-[10px] font-bold uppercase tracking-widest text-nature-muted">{post.category}</span>
              <span className="block text-sm font-serif font-bold text-nature-heading leading-snug mt-1">{post.title}</span>
            </span>
          </a>
        ))}
      </div>
    </nav>
  );
}
