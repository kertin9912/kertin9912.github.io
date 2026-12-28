import type { Metadata } from "next";
import { Fira_Code, Inter } from "next/font/google";
import "./globals.css";

const SITE_URL = "https://kertin9912.github.io";
const SITE_TITLE = "Kertin | AI Full-Stack Engineer";
const SITE_DESCRIPTION =
  "Kertin's personal portfolio covering AI full-stack engineering, Go backend services, AI agent projects, Web security work, experience, resume, and contact information.";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  variable: "--font-fira-code",
  display: "swap",
});

const themeInitializationScript = `
  (function () {
    var hour = new Date().getHours();
    document.documentElement.dataset.theme = hour < 6 || hour >= 18 ? "dark" : "light";
  })();
`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "Kertin",
    type: "profile",
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Kertin",
  url: SITE_URL,
  email: "mailto:kkertin1214@gmail.com",
  jobTitle: "AI Full-Stack Engineer",
  knowsAbout: [
    "AI engineering",
    "Full-stack engineering",
    "AI agents",
    "Go",
    "Gin",
    "Echo",
    "Fiber",
    "GORM",
    "go-zero",
    "Kratos",
    "React",
    "Next.js",
    "TypeScript",
    "SQLite",
    "Durable execution",
    "Web performance",
    "Web security",
  ],
  sameAs: [
    "https://github.com/kertin9912",
    "https://github.com/Jiupeidun",
  ],
  mainEntityOfPage: SITE_URL,
  subjectOf: [
    {
      "@type": "SoftwareSourceCode",
      name: "Zeact",
      codeRepository: "https://github.com/Jiupeidun/Zeact",
      description: "React performance primitives for high-frequency UI scenarios.",
      programmingLanguage: "TypeScript",
    },
    {
      "@type": "SoftwareSourceCode",
      name: "Rivo",
      codeRepository: "https://github.com/Jiupeidun/Rivo",
      description: "AI agent engineering lab for ReAct, planning, multi-agent collaboration, MCP, memory, and RAG.",
      programmingLanguage: "Python",
    },
    {
      "@type": "SoftwareSourceCode",
      name: "Safeguard",
      codeRepository: "https://github.com/kertin9912/kertin9912.github.io/tree/main/safeguard-extension",
      url: `${SITE_URL}/safeguard`,
      description: "Chrome extension for active-tab web security review, covering response headers, CSP, third-party scripts, mixed content, cookies, and DOM security risks.",
      programmingLanguage: "JavaScript",
    },
    {
      "@type": "SoftwareSourceCode",
      name: "Rewind",
      codeRepository: "https://github.com/kertin9912/kertin9912.github.io/tree/main/rewind",
      url: `${SITE_URL}/rewind`,
      description: "Durable, replayable AI agent runtime in Go that journals every LLM and tool step to SQLite, resumes after crashes without repeating completed side effects, and replays runs offline.",
      programmingLanguage: "Go",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${inter.variable} ${firaCode.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
