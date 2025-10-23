import React from "react";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import type { ImageMetadata } from "astro";



type EntryData = {
  title: string;
  description?: string;
  date: string | Date; // islands pass dates as strings; we normalize below
  image?: ImageMetadata | string;
  tags?: string[];
  authors?: string[];
  draft?: boolean;
  homepage?: boolean;
  url?: string;
  linkOpen?: boolean; // default false per schema
};

export type Entry = {
  collection: string; // "blog" | "projects" | "academics" | ...
  slug: string;
  data: EntryData;
};

type Props = {
  entry: Entry;
  showTags?: boolean; // default true (same as your Astro component)
  className?: string;
};

function getImageMeta(image?: ImageMetadata | string) {
  if (!image) return null;
  if (typeof image === "string") {
    return { src: image, width: 1200, height: 630 };
  }
  return { src: image.src, width: image.width, height: image.height };
}

export function BlogCardReact({
  entry,
  showTags = true,
  className,
}: Props): JSX.Element {
  const img = getImageMeta(entry.data.image);
  const formattedDate = formatDate(entry.data.date as any);

  // Matches your original: when showTags is false, use entry.data.url.
  // Otherwise route by collection (blog -> /blog/detail, else -> /projects/detail).
  const linkHref =
    !showTags
      ? entry.data.url ?? "#"
      : entry.collection === "blog"
        ? `/blog/detail/${entry.slug}`: entry.collection === "projects"?
        `/projects/detail/${entry.slug}`: `/academics/detail/${entry.slug}` ;

  const content = (
    <div className="flex flex-col gap-4 sm:flex-row">
      {img && (
        <div className="max-w-[200px] sm:flex-shrink-0">
          <img
            src={img.src}
            alt={entry.data.title}
            width={img.width}
            height={img.height}
            className="object-cover"
            loading="lazy"
          />
        </div>
      )}

      <div className="flex-grow">
        <h3 className="mb-1 text-lg font-semibold">{entry.data.title}</h3>

        {entry.data.description && (
          <p className="mb-2 text-sm text-muted-foreground">
            {entry.data.description}
          </p>
        )}

        <div className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{formattedDate}</span>
        </div>

        {/* In your Astro code: clickable branch always shows tags; non-clickable checks showTags */}
        {(entry.data.linkOpen ? entry.data.tags : showTags && entry.data.tags) && (
          <div className="flex flex-wrap gap-2">
            {entry.data.tags?.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (entry.data.linkOpen) {
    return (
      <div
        className={
          "not-prose rounded-xl border p-4 transition-colors duration-300 ease-in-out hover:bg-secondary/50" +
          (className ? ` ${className}` : "")
        }
      >
        <a href={linkHref} className="block">
          {content}
        </a>
      </div>
    );
  }

  return (
    <div
      className={
        "not-prose rounded-xl border p-4 transition-colors duration-300 ease-in-out" +
        (className ? ` ${className}` : "")
      }
    >
      {content}
    </div>
  );
}