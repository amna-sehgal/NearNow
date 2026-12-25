/**
 * Small, browser-safe catalogues used for the first paint while Supabase
 * requests are in flight. Server responses always replace these values.
 */

export interface StaticMission {
  id: string;
  title: string;
  description: string;
  category: 'Frontend' | 'Backend' | 'AI / ML' | 'DevOps' | 'Open Source';
  xp: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedTime: string;
  skills: string[];
  deliverables: string[];
  completedByCount?: number;
  isCompletedByCurrentUser?: boolean;
}

export const STATIC_MISSIONS: StaticMission[] = [
  {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    title: 'Build a REST API with Auth',
    description: 'Implement JWT authentication and password hashing in Node.js/Express or FastAPI with protected endpoints and rate limiting.',
    category: 'Backend',
    xp: 120,
    difficulty: 'Intermediate',
    estimatedTime: '2-3 hours',
    skills: ['Node.js', 'JWT', 'Express', 'Security'],
    deliverables: ['GitHub Repository link', 'Live API endpoint test via Postman/curl'],
    completedByCount: 42,
  },
  {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12',
    title: 'Deploy Fullstack App with Docker',
    description: 'Containerize a React frontend and Node.js backend using Dockerfile and docker-compose.yml. Deploy to server or cloud provider.',
    category: 'DevOps',
    xp: 150,
    difficulty: 'Intermediate',
    estimatedTime: '3 hours',
    skills: ['Docker', 'DevOps', 'CI/CD', 'Linux'],
    deliverables: ['docker-compose.yml configuration', 'Live deployed URL'],
    completedByCount: 28,
  },
  {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13',
    title: 'Integrate Gemini LLM for AI Features',
    description: 'Build an interactive AI prompt generator or smart resume reviewer using Google Gemini API with streaming responses.',
    category: 'AI / ML',
    xp: 180,
    difficulty: 'Advanced',
    estimatedTime: '3-4 hours',
    skills: ['Gemini API', 'Python', 'Next.js', 'LLMs'],
    deliverables: ['Working demo link', 'Public GitHub repo'],
    completedByCount: 35,
  },
  {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14',
    title: 'Design & Build Responsive Dark Dashboard',
    description: 'Build a glassmorphism dark-mode analytics dashboard in Next.js & Tailwind featuring responsive charts and micro-animations.',
    category: 'Frontend',
    xp: 100,
    difficulty: 'Beginner',
    estimatedTime: '2 hours',
    skills: ['React', 'Next.js', 'TailwindCSS', 'UI/UX'],
    deliverables: ['Vercel deployment link', 'Figma or GitHub repo'],
    completedByCount: 56,
  },
  {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a15',
    title: 'Fix an Open Source Issue & Merge PR',
    description: 'Find a good first issue on a popular open source repository, submit a PR, and get it merged by maintainers.',
    category: 'Open Source',
    xp: 200,
    difficulty: 'Advanced',
    estimatedTime: '4-5 hours',
    skills: ['Git', 'Open Source', 'Code Review', 'Testing'],
    deliverables: ['Merged Pull Request URL'],
    completedByCount: 19,
  },
];

export interface StaticOpportunity {
  id: string;
  title: string;
  companyOrOrg: string;
  type: 'Hackathon' | 'Grant' | 'Bounty' | 'Internship' | 'Fellowship';
  location: string;
  stipendOrPrize?: string;
  deadline: string;
  description: string;
  tags: string[];
  applyUrl: string;
  postedAt?: string;
}

export const STATIC_OPPORTUNITIES: StaticOpportunity[] = [
  {
    id: 'opp-001',
    title: 'HackDelhi 2026 — National Student Hackathon',
    companyOrOrg: 'Delhi Tech Network & DevFolio',
    type: 'Hackathon',
    location: 'IIT Delhi Campus & Hybrid',
    stipendOrPrize: '₹5,000,000 Pool Prize',
    deadline: 'Oct 15, 2026',
    description: '36-hour hackathon focused on AI for India, ClimateTech, and Web3 infrastructure. Top 5 teams get incubator fast-track.',
    tags: ['Hackathon', 'AI', 'Next.js', 'Web3', 'Prize'],
    applyUrl: 'https://devfolio.co',
    postedAt: '2 days ago',
  },
  {
    id: 'opp-002',
    title: 'Open Source Student Fellowship 2026',
    companyOrOrg: 'OSSI India & GitHub Foundation',
    type: 'Fellowship',
    location: 'Remote (India)',
    stipendOrPrize: '₹40,000 / month stipend',
    deadline: 'Sep 30, 2026',
    description: '3-month paid open source fellowship for college undergraduates building developer tooling and public digital infrastructure.',
    tags: ['Fellowship', 'Open Source', 'Node.js', 'Python', 'Stipend'],
    applyUrl: 'https://github.com',
    postedAt: '4 days ago',
  },
  {
    id: 'opp-003',
    title: 'AI Micro-Grant for Student Founders',
    companyOrOrg: 'BuildFast Ventures',
    type: 'Grant',
    location: 'Remote',
    stipendOrPrize: '$2,500 Equity-free Grant',
    deadline: 'Rolling Applications',
    description: 'Equity-free grant for early-stage college teams building LLM applications, local AI models, or devtech tools.',
    tags: ['Grant', 'Equity-Free', 'AI', 'Startups'],
    applyUrl: 'https://buildfast.vc',
    postedAt: '1 week ago',
  },
  {
    id: 'opp-004',
    title: 'Frontend Engineer Intern (Next.js & Tailwind)',
    companyOrOrg: 'NearNow Labs',
    type: 'Internship',
    location: 'Delhi NCR / Remote',
    stipendOrPrize: '₹25,000 / month',
    deadline: 'Oct 01, 2026',
    description: 'Join NearNow engineering team to craft high-performance interactive interfaces, social graph components, and design systems.',
    tags: ['Internship', 'React', 'Next.js', 'TypeScript', 'Frontend'],
    applyUrl: 'https://nearnow.dev/careers',
    postedAt: '3 days ago',
  },
  {
    id: 'opp-005',
    title: 'Solana & Rust Developer Bounty',
    companyOrOrg: 'Superteam India',
    type: 'Bounty',
    location: 'Remote',
    stipendOrPrize: '$1,200 Bounty',
    deadline: 'Sep 25, 2026',
    description: 'Build a decentralized reputation & credential verification smart contract on Solana with TypeScript SDK integration.',
    tags: ['Bounty', 'Rust', 'Solana', 'Web3', 'Crypto'],
    applyUrl: 'https://superteam.fun',
    postedAt: '5 days ago',
  },
];

export interface StaticCommunity {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: 'Web Dev' | 'AI / ML' | 'Open Source' | 'DevOps' | 'Design' | 'Web3' | 'General';
  avatar: string;
  creatorId?: string;
  membersCount: number;
  postsCount: number;
  tags: string[];
  isJoined?: boolean;
  createdAt: string;
}

export const STATIC_COMMUNITIES: StaticCommunity[] = [
  {
    id: 'mock-ai-builders-guild',
    name: 'AI Builders Guild',
    slug: 'ai-builders-guild',
    description: 'A student community for building and testing practical AI products together.',
    category: 'AI / ML',
    avatar: '🤖',
    membersCount: 3,
    postsCount: 1,
    tags: ['AI', 'Next.js', 'TypeScript'],
    createdAt: new Date(0).toISOString(),
  },
  {
    id: 'mock-web-builders',
    name: 'Web Builders Collective',
    slug: 'web-builders-collective',
    description: 'Share frontend patterns, review projects, and find teammates for web builds.',
    category: 'Web Dev',
    avatar: '🌐',
    membersCount: 8,
    postsCount: 4,
    tags: ['React', 'Next.js', 'UI/UX'],
    createdAt: new Date(0).toISOString(),
  },
];
