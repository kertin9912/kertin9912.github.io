"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./page.module.css";

const GITHUB_REPOSITORY = "kertin9912/kertin9912.github.io";
const GITHUB_REPOSITORY_URL = `https://github.com/${GITHUB_REPOSITORY}`;
const GITHUB_LATEST_COMMIT_API = `https://api.github.com/repos/${GITHUB_REPOSITORY}/commits?per_page=1`;

type GitHubCommit = {
  date: string;
  message: string;
  sha: string;
  url: string;
};

type GitHubCommitResponse = {
  commit: {
    author: { date: string | null };
    committer: { date: string | null };
    message: string;
  };
  html_url: string;
  sha: string;
};

let latestCommitRequest: Promise<GitHubCommit> | null = null;

function fetchLatestCommit() {
  if (latestCommitRequest) return latestCommitRequest;

  latestCommitRequest = fetch(GITHUB_LATEST_COMMIT_API, {
    headers: { Accept: "application/vnd.github+json" },
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);

      const commits = (await response.json()) as GitHubCommitResponse[];
      const latestCommit = commits[0];
      const date = latestCommit?.commit.author.date ?? latestCommit?.commit.committer.date;

      if (!latestCommit || !date) throw new Error("Latest GitHub commit is unavailable");

      return {
        date,
        message: latestCommit.commit.message.split("\n", 1)[0],
        sha: latestCommit.sha,
        url: latestCommit.html_url,
      };
    })
    .catch((error) => {
      latestCommitRequest = null;
      throw error;
    });

  return latestCommitRequest;
}

type GitHubStatusCardProps = {
  language: "en" | "cn";
  labels: {
    title: string;
    latestCommit: string;
    loading: string;
    unavailable: string;
    repository: string;
  };
};

export function GitHubStatusCard({ language, labels }: GitHubStatusCardProps) {
  const [commit, setCommit] = useState<GitHubCommit | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isActive = true;

    fetchLatestCommit()
      .then((latestCommit) => {
        if (isActive) setCommit(latestCommit);
      })
      .catch(() => {
        if (isActive) setHasError(true);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const formattedDate = commit
    ? new Intl.DateTimeFormat(language === "cn" ? "zh-CN" : "en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(commit.date))
    : null;

  return (
    <article className={styles.statusCard}>
      <h3 className={styles.statusHeading}>
        <span className={styles.statusPulse} aria-hidden="true" />
        {labels.title}
      </h3>

      <div className={styles.statusCommitPanel} aria-live="polite">
        {commit ? (
          <>
            <p className={styles.statusLabel}>{labels.latestCommit}</p>
            <a className={styles.statusCommitMessage} href={commit.url} target="_blank" rel="noopener noreferrer">
              {commit.message}
            </a>
            <div className={styles.statusCommitMeta}>
              <time dateTime={commit.date}>{formattedDate}</time>
              <code>hash: {commit.sha.slice(0, 7)}</code>
            </div>
          </>
        ) : (
          <p className={styles.statusLoading}>{hasError ? labels.unavailable : labels.loading}</p>
        )}
      </div>

      <a className={styles.statusRepository} href={GITHUB_REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M8 18c-4 1.2-4-2-5-2.5M13 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.7-1.4 5.7-6.2A4.8 4.8 0 0 0 17 6c.1-.3.5-1.6-.1-3.2 0 0-1-.3-3.4 1.2a11.8 11.8 0 0 0-6.1 0C5 2.5 4 2.8 4 2.8 3.4 4.4 3.8 5.7 3.9 6a4.8 4.8 0 0 0-1.2 3.3c0 4.8 2.9 5.9 5.7 6.2-.5.5-.6 1-.5 2V21" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{labels.repository}</span>
        <strong>{GITHUB_REPOSITORY}</strong>
      </a>
    </article>
  );
}

type TypewriterState = {
  isDeleting: boolean;
  wordIndex: number;
  charIndex: number;
};

export function TypeWriter({ words }: { words: readonly string[] }) {
  const [displayText, setDisplayText] = useState("");
  const stateRef = useRef<TypewriterState>({ isDeleting: false, wordIndex: 0, charIndex: 0 });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    stateRef.current = { isDeleting: false, wordIndex: 0, charIndex: 0 };

    const tick = () => {
      const { isDeleting, wordIndex, charIndex } = stateRef.current;
      const currentWord = words[wordIndex % words.length];
      const nextCharIndex = charIndex + (isDeleting ? -1 : 1);
      let nextIsDeleting = isDeleting;
      let nextWordIndex = wordIndex;
      let delay = isDeleting ? 40 : 80;

      setDisplayText(currentWord.slice(0, nextCharIndex));

      if (!isDeleting && nextCharIndex === currentWord.length) {
        delay = 2000;
        nextIsDeleting = true;
      } else if (isDeleting && nextCharIndex === 0) {
        delay = 500;
        nextIsDeleting = false;
        nextWordIndex = wordIndex + 1;
      }

      stateRef.current = {
        isDeleting: nextIsDeleting,
        wordIndex: nextWordIndex,
        charIndex: nextCharIndex,
      };
      timerRef.current = setTimeout(tick, delay);
    };

    const resetTimer = setTimeout(() => setDisplayText(""), 0);
    timerRef.current = setTimeout(tick, 300);

    return () => {
      clearTimeout(resetTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [words]);

  return (
    <span className={styles.typewriter} aria-live="polite">
      <span>{displayText}</span>
      <span className={styles.typewriterCursor} aria-hidden="true" />
    </span>
  );
}

export function SkillTag({ children, accent }: { children: ReactNode; accent: "cyan" | "purple" | "blue" }) {
  return (
    <span className={styles.skillTag} data-accent={accent}>
      {children}
    </span>
  );
}

const SPORTS_ICON = (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="17" stroke="currentColor" strokeWidth="2" />
    <path d="M9 17c8 1 14 6 18 14m12-1c-8-1-14-6-18-14M19 8c-1 7 1 13 7 19m3 13c1-7-1-13-7-19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const MARKETS_ICON = (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M8 37h32M12 31l8-9 7 5 10-14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="31" r="2" fill="currentColor" />
    <circle cx="20" cy="22" r="2" fill="currentColor" />
    <circle cx="27" cy="27" r="2" fill="currentColor" />
    <circle cx="37" cy="13" r="2" fill="currentColor" />
  </svg>
);

type InterestCardProps = {
  variant: "sports" | "markets";
  eyebrow: string;
  title: string;
  description: string;
  tags?: readonly string[];
  accountLabel?: string;
  accountName?: string;
  accountHint?: string;
  accountHref?: string;
};

export function InterestCard({ variant, eyebrow, title, description, tags, accountLabel, accountName, accountHint, accountHref }: InterestCardProps) {
  return (
    <article className={styles.interestCard} data-variant={variant}>
      <div className={styles.interestIcon}>{variant === "sports" ? SPORTS_ICON : MARKETS_ICON}</div>
      <div className={styles.interestContent}>
        <p className={styles.interestEyebrow}>{eyebrow}</p>
        <h3 className={styles.interestTitle}>{title}</h3>
        <p className={styles.interestDescription}>{description}</p>
        {tags ? (
          <div className={styles.interestTags} aria-label={title}>
            {tags.map((tag) => <span key={tag}>{tag}</span>)}
          </div>
        ) : null}
        {accountName ? (
          <div className={styles.wechatCallout}>
            <span className={styles.wechatLabel}>{accountLabel}</span>
            {accountHref ? (
              <a className={styles.wechatAccountLink} href={accountHref} target="_blank" rel="noopener noreferrer">
                {accountName}
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M5 11 11 5M6 5h5v5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            ) : (
              <strong>{accountName}</strong>
            )}
            <span className={styles.wechatHint}>{accountHint}</span>
          </div>
        ) : null}
      </div>
    </article>
  );
}

const ZEACT_POINTS = [
  { x: 80, y: 104 },
  { x: 145, y: 83 },
  { x: 208, y: 72 },
  { x: 270, y: 82 },
  { x: 330, y: 68 },
  { x: 405, y: 38 },
] as const;

const RIVO_NODES = [
  { x: 48, y: 75, label: "IN", radius: 26 },
  { x: 170, y: 75, label: "PLAN", radius: 22 },
  { x: 272, y: 38, label: "A1", radius: 22 },
  { x: 272, y: 112, label: "A2", radius: 22 },
  { x: 372, y: 75, label: "OUT", radius: 24 },
] as const;

function ProjectVisual({ variant, accent }: { variant: "zeact" | "rivo" | "safeguard" | "rewind"; accent: string }) {
  if (variant === "zeact") {
    return (
      <svg viewBox="0 0 420 150" role="img" aria-label="Real-time data waveform preview">
        <defs>
          <linearGradient id="zeact-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#00f5ff" stopOpacity="0.15" />
            <stop offset="0.48" stopColor="#00f5ff" />
            <stop offset="1" stopColor="#3b82f6" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="zeact-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#00f5ff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#00f5ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M14 112C48 108 56 102 80 104S120 122 145 83 182 30 208 72 244 118 270 82 305 45 330 68 368 98 405 38V134H14Z" fill="url(#zeact-fill)" />
        <path d="M14 112C48 108 56 102 80 104S120 122 145 83 182 30 208 72 244 118 270 82 305 45 330 68 368 98 405 38" fill="none" stroke="url(#zeact-line)" strokeWidth="3" strokeLinecap="round" />
        {ZEACT_POINTS.map(({ x, y }, index) => (
          <circle key={x} cx={x} cy={y} r={index === ZEACT_POINTS.length - 1 ? 5 : 3} fill={index === ZEACT_POINTS.length - 1 ? accent : "#0a0a0f"} stroke={accent} strokeWidth="2" />
        ))}
        <rect x="18" y="18" width="80" height="22" rx="5" fill="rgba(0,245,255,0.08)" stroke="rgba(0,245,255,0.28)" />
        <text x="31" y="33" fill={accent} fontFamily="monospace" fontSize="10">60 FPS</text>
      </svg>
    );
  }

  if (variant === "safeguard") {
    return (
      <svg viewBox="0 0 420 150" role="img" aria-label="Frontend security scan preview">
        <defs>
          <linearGradient id="safeguard-shield" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#22c55e" stopOpacity="0.95" />
            <stop offset="1" stopColor="#00f5ff" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <path d="M210 22 272 43v39c0 35-22 58-62 72-40-14-62-37-62-72V43Z" fill="rgba(34,197,94,0.08)" stroke="url(#safeguard-shield)" strokeWidth="2" />
        <path d="m185 82 18 18 36-43" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <g fontFamily="monospace" fontSize="10">
          <rect x="28" y="32" width="98" height="24" rx="6" fill="rgba(34,197,94,0.08)" stroke="rgba(34,197,94,0.35)" />
          <text x="44" y="48" fill="#86efac">CSP OK</text>
          <rect x="28" y="82" width="118" height="24" rx="6" fill="rgba(0,245,255,0.07)" stroke="rgba(0,245,255,0.28)" />
          <text x="43" y="98" fill="#67e8f9">HEADERS</text>
          <rect x="286" y="32" width="106" height="24" rx="6" fill="rgba(250,204,21,0.08)" stroke="rgba(250,204,21,0.35)" />
          <text x="302" y="48" fill="#fde68a">3P SCRIPTS</text>
          <rect x="286" y="82" width="98" height="24" rx="6" fill="rgba(248,113,113,0.08)" stroke="rgba(248,113,113,0.35)" />
          <text x="302" y="98" fill="#fca5a5">XSS RISK</text>
        </g>
      </svg>
    );
  }

  if (variant === "rewind") {
    return (
      <svg viewBox="0 0 420 150" role="img" aria-label="Journaled run timeline with a crash and resume preview">
        <defs>
          <linearGradient id="rewind-line" x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="#f59e0b" stopOpacity="0.3" />
            <stop offset="0.7" stopColor="#f59e0b" />
            <stop offset="1" stopColor="#fbbf24" stopOpacity="0.8" />
          </linearGradient>
        </defs>
        <rect x="20" y="14" width="124" height="22" rx="5" fill="rgba(245,158,11,0.08)" stroke="rgba(245,158,11,0.3)" />
        <text x="32" y="29" fill="#fbbf24" fontFamily="monospace" fontSize="10">SQLITE JOURNAL</text>
        <text x="402" y="29" fill="#fcd34d" fontFamily="monospace" fontSize="10" textAnchor="end">0 events lost</text>

        <path d="M32 76H388" stroke="url(#rewind-line)" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" opacity="0.55" />
        <path d="M32 76H204" stroke="url(#rewind-line)" strokeWidth="2" strokeLinecap="round" />

        <circle cx="56" cy="76" r="4" fill="#f59e0b" />
        <circle cx="112" cy="76" r="11" fill="rgba(10,10,15,0.82)" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="112" y="80" fill="#fde68a" fontFamily="monospace" fontSize="9" textAnchor="middle">LLM</text>
        <circle cx="166" cy="76" r="11" fill="rgba(10,10,15,0.82)" stroke="#f59e0b" strokeWidth="1.5" />
        <text x="166" y="80" fill="#fde68a" fontFamily="monospace" fontSize="8" textAnchor="middle">TOOL</text>

        <circle cx="222" cy="76" r="12" fill="rgba(248,113,113,0.1)" stroke="#f87171" strokeWidth="1.5" />
        <path d="M218 66l5 9-4 1 4 9" fill="none" stroke="#fca5a5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <text x="222" y="54" fill="#fca5a5" fontFamily="monospace" fontSize="9" textAnchor="middle">CRASH</text>

        <circle cx="296" cy="76" r="12" fill="rgba(245,158,11,0.14)" stroke="#f59e0b" strokeWidth="1.5" />
        <path d="M292 70l8 6-8 6z" fill="#fbbf24" />
        <text x="296" y="54" fill="#fcd34d" fontFamily="monospace" fontSize="9" textAnchor="middle">RESUME</text>

        <path d="M222 94C222 128 296 128 296 94" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round" />
        <path d="M290 100l6-7 6 7" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

        <circle cx="360" cy="76" r="11" fill="rgba(10,10,15,0.82)" stroke="#fbbf24" strokeWidth="1.5" />
        <path d="M355 76l4 4 7-8" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="256" y="143" fill="#fcd34d" fontFamily="monospace" fontSize="9" textAnchor="middle">replay · idempotent retry</text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 420 150" role="img" aria-label="Multi-agent execution graph preview">
      <defs>
        <linearGradient id="rivo-flow" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#a855f7" stopOpacity="0.25" />
          <stop offset="0.5" stopColor="#a855f7" />
          <stop offset="1" stopColor="#3b82f6" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#rivo-flow)" strokeWidth="2">
        <path d="M74 75h74M192 75c30 0 26-37 58-37M192 75c30 0 26 37 58 37M294 38c36 0 28 37 56 37M294 112c36 0 28-37 56-37" />
      </g>
      {RIVO_NODES.map((node, index) => (
        <g key={node.label}>
          <circle cx={node.x} cy={node.y} r={node.radius} fill={index === 1 ? "rgba(168,85,247,0.16)" : "rgba(10,10,15,0.82)"} stroke={accent} strokeOpacity={index === 1 ? 1 : 0.55} strokeWidth="1.5" />
          <text x={node.x} y={node.y + 3.5} fill={index === 1 ? accent : "#94a3b8"} textAnchor="middle" fontFamily="monospace" fontSize="9">{node.label}</text>
        </g>
      ))}
      <circle cx="213" cy="75" r="3" fill={accent} />
      <circle cx="323" cy="75" r="3" fill={accent} />
    </svg>
  );
}

type ProjectCardProps = {
  index: string;
  name: string;
  kind: string;
  description: string;
  status: string;
  tags: readonly string[];
  accent: string;
  variant: "zeact" | "rivo" | "safeguard" | "rewind";
  sourceHref?: string;
  sourceLabel?: string;
  demoHref?: string;
  demoLabel: string;
};

export function ProjectCard({ index, name, kind, description, status, tags, accent, variant, sourceHref, sourceLabel, demoHref, demoLabel }: ProjectCardProps) {
  return (
    <article className={styles.projectCard} style={{ "--accent": accent } as CSSProperties}>
      <div className={styles.projectCardInner}>
        <div className={styles.projectTopline}>
          <span className={styles.projectIndex}>PROJECT_{index}</span>
          <span className={styles.projectStatus}>{status}</span>
        </div>
        <div className={styles.projectVisual}><ProjectVisual variant={variant} accent={accent} /></div>
        <p className={styles.projectKind}>{kind}</p>
        <h3 className={styles.projectName}>{name}</h3>
        <p className={styles.projectDescription}>{description}</p>
        <div className={styles.techList} aria-label={`${name} technology stack`}>
          {tags.map((tag) => <span className={styles.techTag} key={tag}>{tag}</span>)}
        </div>
        {sourceHref || demoHref ? (
          <div className={styles.projectActions}>
            {sourceHref && sourceLabel ? (
              <a className={styles.projectLink} href={sourceHref} target="_blank" rel="noreferrer">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3.3-.4 6.8-1.6 6.8-7A5.4 5.4 0 0 0 19.4 4 5 5 0 0 0 19.3.5S18.2.1 15 1.8a13.4 13.4 0 0 0-7 0C4.8.1 3.7.5 3.7.5A5 5 0 0 0 3.6 4a5.4 5.4 0 0 0-1.4 3.7c0 5.4 3.5 6.6 6.8 7A4.8 4.8 0 0 0 8 18v4M8 19c-3 .9-3-1.5-4-2" />
                </svg>
                {sourceLabel}
              </a>
            ) : null}
            {demoHref ? (
              <a className={styles.projectLink} href={demoHref} target="_blank" rel="noreferrer">
                {demoLabel}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m7 17 10-10M7 7h10v10" />
                </svg>
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
