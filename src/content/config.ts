import { defineCollection, z } from 'astro:content'

const skills = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    items: z.array(
      z.object({
        name: z.string(),
      }),
    ),
  }),
})

const academics = defineCollection({
  type: 'content',
  schema: ({ image }) =>
    z.object({
      title: z
        .string()
        .max(
          60,
          'Title should be 60 characters or less for optimal Open Graph display.',
        ),
      linkOpen: z.boolean().default(false),
      description: z
        .string()
        .max(
          155,
          'Description should be 155 characters or less for optimal Open Graph display.',
        ),
      date: z.coerce.date(),
      image: image()
        .refine((img) => img.width === 1200 && img.height === 630, {
          message:
            'The image must be exactly 1200px × 630px for Open Graph requirements.',
        })
        .optional(),
      tags: z.array(z.string()).optional(),
      authors: z.array(z.string()).optional(),
      homepage: z.boolean().optional(),
      highlight: z.boolean().optional(),
      draft: z.boolean().optional(),
      url: z.string().url().optional()
    }),
}) 


const projects = defineCollection({
  type: 'content',
  schema: ({ image }) =>
    z.object({
      title: z
        .string()
        .max(
          60,
          'Title should be 60 characters or less for optimal Open Graph display.',
        ),
      linkOpen: z.boolean().default(false),
      description: z
        .string()
        .max(
          155,
          'Description should be 155 characters or less for optimal Open Graph display.',
        ),
      date: z.coerce.date(),
      image: image()
        .refine((img) => img.width === 1200 && img.height === 630, {
          message:
            'The image must be exactly 1200px × 630px for Open Graph requirements.',
        })
        .optional(),
      tags: z.array(z.string()).optional(),
      authors: z.array(z.string()).optional(),
      draft: z.boolean().optional(),
      homepage: z.boolean().optional(),
      highlight: z.boolean().optional(),
      url: z.string().url().optional(),
      /** Live hosted demo URL; adds a "Live demo" button to the page header */
      demo: z.string().url().optional(),
      /** PDF served from /public; adds "View report" and "Download PDF" to the page header */
      report: z
        .object({
          href: z.string().regex(/^\/.+\.pdf$/, 'Use a path under /public, e.g. /reports/name.pdf'),
          filename: z.string().endsWith('.pdf'),
        })
        .optional(),
    }),
})

const authors = defineCollection({
  type: 'content',
  schema: z.object({
    name: z.string(),
    pronouns: z.string().optional(),
    tags: z.array(z.string()).optional(),
    avatar: z.string().url(),
    bio: z.string().optional(),
    mail: z.string().email().optional(),
    website: z.string().url().optional(),
    twitter: z.string().url().optional(),
    github: z.string().url().optional(),
    linkedin: z.string().url().optional(),
    discord: z.string().url().optional(), 
  }),
})

const blog = defineCollection({
  type: 'content',
  schema: ({ image }) =>
    z.object({
      title: z
        .string()
        .max(
          60,
          'Title should be 60 characters or less for optimal Open Graph display.',
        ),
      linkOpen: z.boolean().default(false),
      description: z
        .string()
        .max(
          155,
          'Description should be 155 characters or less for optimal Open Graph display.',
        ),
      date: z.coerce.date(),
      image: image()
        .refine((img) => img.width === 1200 && img.height === 630, {
          message:
            'The image must be exactly 1200px × 630px for Open Graph requirements.',
        })
        .optional(),
      tags: z.array(z.string()).optional(),
      authors: z.array(z.string()).optional(),
      draft: z.boolean().optional(),
      homepage: z.boolean().optional(),
      highlight: z.boolean().optional(),
      url: z.string().url().optional(),
    }),
})

// const projects = defineCollection({
//   type: 'content',
//   schema: ({ image }) =>
//     z.object({
//       name: z.string(),
//       description: z.string(),
//       tags: z.array(z.string()),
//       image: image().refine((img) => img.width === 1200 && img.height === 630, {
//         message:
//           'The image must be exactly 1200px × 630px for Open Graph requirements.',
//       }),
//       link: z.string().url().optional(),
      
//     }),
// })

export const collections = { blog, authors, projects, skills, academics }
