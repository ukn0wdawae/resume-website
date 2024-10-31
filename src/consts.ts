export type Site = {
  TITLE: string
  DESCRIPTION: string
  EMAIL: string
  NUM_POSTS_ON_HOMEPAGE: number
  POSTS_PER_PAGE: number
  SITEURL: string
}

export type Link = {
  href: string
  label: string
}

export const SITE: Site = {
  TITLE: 'Manvith Reddy Dayam ',
  DESCRIPTION:
    'Hey, Welcome to my Resume Page. Please feel free to contact me on the social media provided if you have any employement opportunities',
  EMAIL: 'manvith10dayam@gmail.com',
  NUM_POSTS_ON_HOMEPAGE: 3,
  POSTS_PER_PAGE: 5,
  SITEURL: 'https://un0wdawae.vercel.app/',
}

export const NAV_LINKS: Link[] = [
  { href: '/academics', label: 'academics' },
  { href: '/projects', label: 'projects' },
  // { href: '/recreation', label: 'recreation' },
  { href: '/future', label: 'future' },
  
]

export const SOCIAL_LINKS: Link[] = [
  { href: 'https://github.com/ukn0wdawae', label: 'GitHub' },
  {
    href: 'https://www.youtube.com/@manvithdayam3843/videos',
    label: 'Youtube',
  },
  // { href: 'https://wa.me/+19044970999 ', label: 'Whatsapp' },
  { href: 'https://www.instagram.com/manvithdayam/', label: 'Instagram' },
  { href: 'manvith10dayam@gmail.com', label: 'Email' },

  ,
]
