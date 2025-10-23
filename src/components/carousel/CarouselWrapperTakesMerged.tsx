import React from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import  {BlogCardReact}  from "@/components/carousel/BlogCardReact";


// Replace `any` with your real entry types if you have them.
type BlogItem = { kind: "blog"; entry: any };
type ProjectItem = { kind: "projects"; entry: any };
type AcademicItem = { kind: "academics"; entry: any };
export type MergedItem = BlogItem | ProjectItem | AcademicItem;

type Props = {
  items: MergedItem[];
  // Optional customization
  opts?: React.ComponentProps<typeof Carousel>["opts"];
  className?: string;
  itemClassName?: string; // control slides-per-view with Tailwind basis classes
  getKey?: (item: MergedItem, index: number) => React.Key;
  showTags?: boolean;
};

const defaultGetKey = (item: MergedItem, i: number) => {
  const e: any = item.entry;
  return e?.id ?? e?.slug ?? e?._id ?? `${item.kind}-${i}`;
};

export default function CarouselWrapperTakesMerged({
  items,
  opts = { loop: true, align: "start" },
  className,
  // Example: "basis-full md:basis-1/2 lg:basis-1/3" for 1/2/3 per row
  itemClassName = "basis-full",
  showTags = true,
  getKey = defaultGetKey,
}: Props) {
  return (
    <Carousel opts={opts} className={className}>
      <CarouselContent>
        {items.map((item, i) => (
          <CarouselItem key={getKey(item, i)} className={itemClassName}>
            <BlogCardReact entry={item.entry} showTags={showTags} />
          </CarouselItem>
        ))}
      </CarouselContent>

      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );
}