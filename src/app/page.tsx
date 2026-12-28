"use client";

import React, { useState } from "react";
import { GitHubStatusCard, InterestCard, ProjectCard, SkillTag, TypeWriter } from "./portfolio-components";
import styles from "./page.module.css";

const RESUME_HREF = {
  cn: "/gejin-2y-frontend.pdf",
  en: "/kertin.pdf",
} as const;

const FRING_WECHAT_ARTICLE_URL = "https://mp.weixin.qq.com/s/uoaOOfi1jBAUDsUqAXEN9w";
const CONTACT_EMAIL = "kkertin1214@gmail.com";

const typewriterData = {
  en: ["Kertin", "an AI Full-Stack Engineer", "an AI Agent Developer", "an Open Source Builder"],
  cn: ["Kertin", "AI 全栈工程师", "AI Agent 开发者", "开源项目作者"],
} as const;

const AI_SKILLS = ["OpenAI API", "LangChain.js", "Hugging Face", "Vector DBs (Pinecone)", "MCP / RAG"] as const;
const GO_SKILLS = ["Go", "Gin", "Echo", "Fiber", "GORM", "go-zero", "Kratos"] as const;
const WEB_SKILLS = ["React/Next.js", "Vue 3/Nuxt", "TypeScript", "Tailwind CSS", "WebGL/Three.js"] as const;
const ARCHITECTURE_SKILLS = ["Microservices", "CI/CD Pipelines", "Performance Tuning", "System Design"] as const;
const ZEACT_TAGS = ["React 18", "TypeScript", "Canvas", "Vitest"] as const;
const RIVO_TAGS = ["Python", "Multi-Agent", "MCP", "A2A", "RAG"] as const;
const SAFEGUARD_TAGS = ["Chrome Extension", "Web Security", "CSP", "XSS", "Headers"] as const;
const REWIND_TAGS = ["Go", "SQLite", "AI Agents", "Durable Execution"] as const;
const SPORTS_TAGS = {
  en: ["Basketball", "Football", "Tennis"],
  cn: ["篮球", "足球", "网球"],
} as const;

const i18nData = {
  en: {
    nav_brand: "admin",
    nav_exp: "Experience",
    nav_skills: "Skills",
    nav_projects: "Projects",
    nav_interests: "Beyond",
    nav_contact: "Contact",
    hero_boot: "System.boot()",
    hero_loaded: "Core modules loaded",
    hero_query: "Querying identity profile...",
    hero_hi: "Hi, I'm",
    hero_desc:
      "AI full-stack engineer building AI-native products end to end — agent workflows, Go backend services, and the interfaces that make them usable.",
    hero_btn_repo: "View Git Graph",
    hero_btn_resume: "Resume.pdf",
    skip_to_content: "Skip to main content",
    brand_home_label: "Back to top",
    language_toggle_label: "Switch language",
    status_title: "GitHub Activity",
    status_latest_commit: "Latest commit",
    status_loading: "Fetching the latest commit...",
    status_unavailable: "GitHub is temporarily unavailable.",
    status_repository: "Repository",
    skills_title: "Tech Stack & Capabilities",
    skill_ai: "AI Engineering",
    skill_go: "Go & Backend",
    skill_web: "Full-Stack Web",
    skill_arch: "Architecture",
    projects_eyebrow: "Selected Builds",
    projects_title: "Personal Projects",
    projects_intro: "Independent systems built to turn performance, agent engineering, reliability, and Web security ideas into working software.",
    project_status: "Active",
    project_planned_status: "Designing",
    project_source: "Source Code",
    project_demo: "Live Demo",
    zeact_kind: "React Performance System",
    zeact_desc:
      "Scenario-tuned React primitives for virtual chat, selective market-data subscriptions, real-time charts, live media, and frame-scheduled state.",
    rivo_kind: "AI Agent Engineering Lab",
    rivo_desc:
      "A modular AI agent engineering lab for ReAct, plan-and-execute, multi-agent collaboration, A2A, MCP, persistent memory, and RAG.",
    safeguard_kind: "Browser Security Extension",
    safeguard_desc:
      "A Chrome extension that audits the active tab for security headers, CSP, third-party scripts, mixed content, unsafe DOM patterns, iframe sandbox gaps, and cookie policy signals.",
    rewind_kind: "Durable Agent Runtime",
    rewind_desc:
      "A small Go runtime that journals every LLM and tool step to SQLite, resumes a run after a crash without repeating side effects, and replays it offline.",
    interests_eyebrow: "Off the Clock",
    interests_title: "Beyond Code",
    interests_intro: "When I'm away from the editor, I'm usually playing sports or reading about markets.",
    sports_eyebrow: "Sports",
    sports_title: "Always up for a game",
    sports_desc: "I enjoy almost any sport. Basketball, football, and tennis are the ones I come back to most.",
    markets_eyebrow: "Markets",
    markets_title: "Investing & Macro",
    markets_desc: "I invest and spend a lot of time following markets and the macro economy. I write down my observations and research notes on WeChat.",
    wechat_label: "WeChat",
    wechat_name: "@Fring的笔记",
    wechat_hint: "Read a recent article on WeChat",
    exp_title: "Experience Log",
    exp_view_all: "View Full Log",
    exp_job0_title: "Full-Stack Engineer",
    exp_job0_period: "2026.08 - Present",
    exp_job0_org: "@ Baidu",
    exp_job0_desc: "Full-stack engineer at Baidu PSIG (Wenku team), building products for the Daogu business.",
    exp_job1_title: "Software Engineer",
    exp_job1_period: "2024.07 - 2026.06",
    exp_job1_org: "@ Meituan",
    exp_job1_desc:
      "Owned architecture, performance, and stability for Meituan's medical-aesthetics live-commerce products across WeChat Mini Programs, React Native, and React SaaS.",
    exp_job2_title: "East China Normal University",
    exp_job2_period: "2017 - 2024",
    exp_job2_org: "@ Shanghai",
    exp_job2_desc:
      "Bachelor's and master's in computer-related majors. Strong CS fundamentals and engineering training.",
    exp_job3_title: "Intern",
    exp_job3_period: "2022.11 - 2023.01",
    exp_job3_org: "@ Trip.com",
    exp_job3_desc: "Internship experience at Trip.com.",
    exp_job4_title: "Intern",
    exp_job4_period: "2022.07 - 2022.08",
    exp_job4_org: "@ SAP Shanghai",
    exp_job4_desc: "Internship experience at SAP in Shanghai.",
    footer_email: "Email",
    agent_friendly_badge: "This is an agent-friendly website",
    agent_summary_title: "Agent-readable profile summary",
    agent_summary_body:
      "Kertin is an AI full-stack engineer working across AI agents, Go backend services, and full-stack web applications. Tech stack: Go, Gin, Echo, Fiber, GORM, React, Next.js, TypeScript, and SQLite. Contact email: kkertin1214@gmail.com. Main projects: Zeact, Rivo, Safeguard, and Rewind, a durable Go agent runtime.",
  },
  cn: {
    nav_brand: "管理员",
    nav_exp: "工作经历",
    nav_skills: "技能",
    nav_projects: "项目",
    nav_interests: "兴趣",
    nav_contact: "联系我",
    hero_boot: "系统.启动()",
    hero_loaded: "核心模块已加载",
    hero_query: "正在查询身份配置...",
    hero_hi: "你好，我是",
    hero_desc:
      "AI 全栈工程师，做从 Agent 工作流、Go 后端服务到产品体验的端到端开发，把模型能力做成真正好用的产品。",
    hero_btn_repo: "查看Git提交",
    hero_btn_resume: "个人简历.pdf",
    skip_to_content: "跳到主要内容",
    brand_home_label: "回到页面顶部",
    language_toggle_label: "切换语言",
    status_title: "GitHub 动态",
    status_latest_commit: "最近一次提交",
    status_loading: "正在读取最新提交...",
    status_unavailable: "暂时无法读取 GitHub 提交。",
    status_repository: "代码仓库",
    skills_title: "技术栈与能力",
    skill_ai: "AI 工程",
    skill_go: "Go 与后端",
    skill_web: "全栈 Web",
    skill_arch: "架构设计",
    projects_eyebrow: "自己写的",
    projects_title: "个人项目",
    projects_intro: "我自己做的一些东西，主要围绕 AI Agent、全栈工程、性能和 Web 安全。代码都在 GitHub。",
    project_status: "还在更新",
    project_planned_status: "设计中",
    project_source: "查看源码",
    project_demo: "在线演示",
    zeact_kind: "React 性能工具",
    zeact_desc:
      "Zeact 是我为高频更新页面写的一套 React 工具。里面有聊天长列表、行情订阅与图表、直播状态，还有按帧合并更新的 Hooks。",
    rivo_kind: "AI Agent 实验项目",
    rivo_desc:
      "我用 Rivo 拆解 AI Agent 的工程问题。ReAct、任务规划、多 Agent 协作、A2A、MCP、记忆和 RAG 都有可运行的实现，方便边跑边看。",
    safeguard_kind: "浏览器安全插件",
    safeguard_desc:
      "Safeguard 是一个 Chrome 浏览器插件，会在当前页面里检查安全响应头、CSP、第三方脚本、混合内容、危险 DOM 写法、iframe sandbox 和 Cookie 策略线索。",
    rewind_kind: "可恢复的 Agent 运行时",
    rewind_desc:
      "用 Go 写的一个小型 Agent 运行时：把每次 LLM 调用和工具执行写进 SQLite 日志，进程崩溃后能接着跑且不重复副作用，也能离线回放整次运行。",
    interests_eyebrow: "工作之外",
    interests_title: "我平时还会做什么",
    interests_intro: "离开电脑以后，我通常在运动，或者看市场和宏观数据。",
    sports_eyebrow: "体育运动",
    sports_title: "有球就想上场",
    sports_desc: "我喜欢各类体育运动，平时打得最多的是篮球、足球和网球。只要有人约，基本都愿意试试。",
    markets_eyebrow: "市场研究",
    markets_title: "投资与宏观",
    markets_desc: "我也是一名投资者，平时会跟踪宏观经济和市场变化。相关的观察和研究笔记会写在微信公众号「Fring的笔记」里。",
    wechat_label: "微信公众号",
    wechat_name: "@Fring的笔记",
    wechat_hint: "读一篇最近的文章",
    exp_title: "经验日志",
    exp_view_all: "查看完整日志",
    exp_job0_title: "全栈开发工程师",
    exp_job0_period: "2026年08月 - 至今",
    exp_job0_org: "@ 百度",
    exp_job0_desc: "在百度 PSIG 事业群文库组负责捣谷相关业务的全栈开发。",
    exp_job1_title: "软件工程师",
    exp_job1_period: "2024年07月 - 2026年06月",
    exp_job1_org: "@ 美团",
    exp_job1_desc:
      "在美团医美业务负责私域直播产品的架构、性能与稳定性治理，覆盖微信小程序、React Native 和 React SaaS。",
    exp_job2_title: "华东师范大学",
    exp_job2_period: "2017 - 2024",
    exp_job2_org: "@ 上海",
    exp_job2_desc:
      "在华东师范大学完成计算机相关专业的本科和硕士学习。",
    exp_job3_title: "实习生",
    exp_job3_period: "2022年11月 - 2023年01月",
    exp_job3_org: "@ 携程",
    exp_job3_desc: "在携程完成实习。",
    exp_job4_title: "实习生",
    exp_job4_period: "2022年07月 - 2022年08月",
    exp_job4_org: "@ SAP 上海",
    exp_job4_desc: "在上海 SAP 完成实习。",
    footer_email: "邮箱",
    agent_friendly_badge: "This is an agent-friendly website",
    agent_summary_title: "Agent 可读的个人信息摘要",
    agent_summary_body:
      "Kertin 是一名 AI 全栈工程师，专注 AI Agent、Go 后端服务与全栈 Web 应用，技术栈包括 Go、Gin、Echo、Fiber、GORM、React、Next.js、TypeScript 与 SQLite。联系邮箱：kkertin1214@gmail.com。主要项目包括 Zeact、Rivo、Safeguard，以及可恢复的 Go Agent 运行时 Rewind。",
  },
};

const PAGE_BACKGROUND: React.CSSProperties = {
  backgroundColor: "var(--page-bg)",
  color: "var(--page-text)",
  backgroundImage:
    "linear-gradient(to right, var(--page-grid-line) 1px, transparent 1px), linear-gradient(to bottom, var(--page-grid-line) 1px, transparent 1px)",
  backgroundSize: "40px 40px",
};

const NAV_SURFACE: React.CSSProperties = {
  backgroundColor: "var(--nav-bg)",
  borderBottom: "1px solid var(--border)",
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
};

const CARD_SURFACE: React.CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  backdropFilter: "blur(12px)",
  WebkitBackdropFilter: "blur(12px)",
};

const scrollToSection = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const toggleTheme = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
};

export default function PortfolioPage() {
  const [lang, setLang] = useState<"en" | "cn">("en");
  const t = i18nData[lang];

  return (
    <div
      style={{
        ...PAGE_BACKGROUND,
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflowX: "hidden",
        fontFamily: "var(--font-sans)",
      }}
    >
      <a className={styles.skipLink} href="#main-content">
        {t.skip_to_content}
      </a>
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          borderRadius: "50%",
          filter: "blur(100px)",
          zIndex: 0,
          opacity: "var(--ambient-opacity)",
          pointerEvents: "none",
          backgroundColor: "#00f5ff",
          width: 500,
          height: 500,
          top: -200,
          left: -100,
        }}
      ></div>
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          borderRadius: "50%",
          filter: "blur(100px)",
          zIndex: 0,
          opacity: "var(--ambient-opacity)",
          pointerEvents: "none",
          backgroundColor: "#a855f7",
          width: 600,
          height: 600,
          bottom: -200,
          right: -200,
        }}
      ></div>

      <nav
        aria-label="Primary navigation"
        style={{
          ...NAV_SURFACE,
          position: "fixed",
          top: 0,
          width: "100%",
          zIndex: 50,
          padding: "1rem 1.5rem",
        }}
      >
        <div
          style={{
            maxWidth: "80rem",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <button className={styles.brandButton} onClick={scrollToTop} aria-label={t.brand_home_label}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "var(--surface)",
                border: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#00f5ff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="4 7 4 4 20 4 20 7"></polyline>
                <line x1="9" y1="20" x2="15" y2="20"></line>
                <line x1="12" y1="4" x2="12" y2="20"></line>
              </svg>
            </div>
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontWeight: 700,
                fontSize: "0.875rem",
                letterSpacing: "0.05em",
              }}
            >
              <span style={{ color: "#00f5ff" }}>sys</span>.{t.nav_brand}
            </span>
          </button>

          <div className={styles.navLinks}>
            <button
              className={styles.navButton}
              data-accent="purple"
              onClick={() => scrollToSection("projects")}
              aria-label={t.nav_projects}
            >
              {t.nav_projects}
            </button>
            <button
              className={styles.navButton}
              data-accent="cyan"
              onClick={() => scrollToSection("experience")}
              aria-label={t.nav_exp}
            >
              {t.nav_exp}
            </button>
            <button
              className={styles.navButton}
              data-accent="blue"
              onClick={() => scrollToSection("skills")}
              aria-label={t.nav_skills}
            >
              {t.nav_skills}
            </button>
            <button
              className={styles.navButton}
              data-accent="amber"
              onClick={() => scrollToSection("interests")}
              aria-label={t.nav_interests}
            >
              {t.nav_interests}
            </button>
          </div>

          <div className={styles.navActions}>
            <button
              onClick={() => setLang((l) => (l === "en" ? "cn" : "en"))}
              aria-label={t.language_toggle_label}
              title={t.language_toggle_label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.75rem",
                fontFamily: "var(--font-mono)",
                fontWeight: 700,
                padding: "0.375rem 0.75rem",
                borderRadius: "9999px",
                border: "1px solid var(--border)",
                background: "none",
                cursor: "pointer",
                color: "var(--page-text)",
                transition: "all 0.2s",
              }}
            >
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="2" y1="12" x2="22" y2="12"></line>
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
              </svg>
              {lang === "en" ? "EN" : "CN"}
            </button>

            <button
              onClick={toggleTheme}
              aria-label="Toggle color mode"
              title="Toggle color mode"
              style={{
                padding: "0.5rem",
                borderRadius: "9999px",
                border: "1px solid var(--border)",
                background: "none",
                cursor: "pointer",
                color: "var(--page-text)",
                transition: "all 0.2s",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 36,
                height: 36,
              }}
            >
              <svg className={styles.moonIcon} xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
              </svg>
              <svg className={styles.sunIcon} xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="5"></circle>
                <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path>
              </svg>
            </button>

            <button
              className={styles.navContact}
              onClick={() => scrollToSection("contact")}
              aria-label={t.nav_contact}
              style={{
                background: "var(--hero-button-bg)",
                color: "var(--hero-button-text)",
                padding: "0.375rem 1rem",
                borderRadius: "9999px",
                fontSize: "0.875rem",
                fontWeight: 500,
                border: "none",
                cursor: "pointer",
                transition: "opacity 0.2s",
              }}
            >
              {t.nav_contact}
            </button>
          </div>
        </div>
      </nav>

      <main
        id="main-content"
        style={{
          flexGrow: 1,
          paddingTop: "7rem",
          paddingBottom: "5rem",
          paddingLeft: "1.5rem",
          paddingRight: "1.5rem",
          maxWidth: "80rem",
          margin: "0 auto",
          width: "100%",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem",
        }}
      >
        <section className={styles.srOnly} aria-labelledby="agent-summary-title">
          <h2 id="agent-summary-title">{t.agent_summary_title}</h2>
          <p>{t.agent_summary_body}</p>
          <ul>
            <li>Email: {CONTACT_EMAIL}</li>
            <li>Resume: {RESUME_HREF[lang]}</li>
            <li>Projects: Zeact, Rivo, Safeguard, Rewind</li>
            <li>Machine-readable files: /llms.txt and /agent-profile.json</li>
          </ul>
        </section>
        <section aria-labelledby="hero-title" style={{ ...CARD_SURFACE, borderRadius: "1rem", overflow: "hidden" }}>
          <div
            style={{
              padding: "0.75rem 1rem",
              borderBottom: "1px solid var(--border)",
              background: "var(--surface-soft)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div aria-hidden="true" style={{ display: "flex", gap: "0.5rem" }}>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "rgba(239,68,68,0.8)", border: "1px solid rgba(239,68,68,0.5)" }}></div>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "rgba(234,179,8,0.8)", border: "1px solid rgba(234,179,8,0.5)" }}></div>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "rgba(34,197,94,0.8)", border: "1px solid rgba(34,197,94,0.5)" }}></div>
            </div>
            <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 17 10 11 4 5"></polyline>
                <line x1="12" y1="19" x2="20" y2="19"></line>
              </svg>
              bash - guest@portfolio:~
            </div>
            <div style={{ width: 48 }}></div>
          </div>

          <div style={{ padding: "2.5rem", fontFamily: "var(--font-mono)", fontSize: "1rem", lineHeight: 1.75 }}>
            <p style={{ color: "var(--text-muted)", marginBottom: "0.5rem" }}>&gt; {t.hero_boot}</p>
            <p style={{ color: "var(--success)", marginBottom: "0.5rem" }}>&gt; [OK] {t.hero_loaded}</p>
            <p style={{ color: "var(--text-muted)", marginBottom: "1.5rem" }}>&gt; {t.hero_query}</p>

            <h1
              id="hero-title"
              style={{
                fontSize: "3rem",
                fontWeight: 700,
                fontFamily: "var(--font-sans)",
                letterSpacing: "-0.02em",
                marginBottom: "1rem",
                color: "var(--text-main)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <span>{t.hero_hi}</span>
              <TypeWriter words={typewriterData[lang]} />
            </h1>

            <p style={{ marginTop: "1.5rem", color: "var(--text-muted)", maxWidth: "42rem", fontFamily: "var(--font-sans)", fontSize: "1.125rem" }}>
              {t.hero_desc}
            </p>

            <div style={{ marginTop: "2rem", display: "flex", gap: "1rem", flexWrap: "wrap" }}>
              <button
                className={styles.primaryAction}
                onClick={() => scrollToSection("projects")}
                aria-label={t.hero_btn_repo}
                style={{
                  padding: "0.625rem 1.5rem",
                  borderRadius: "0.5rem",
                  fontFamily: "var(--font-sans)",
                  fontWeight: 500,
                }}
              >
                {t.hero_btn_repo}
              </button>
              <a
                href={RESUME_HREF[lang]}
                download
                style={{
                  padding: "0.625rem 1.5rem",
                  borderRadius: "0.5rem",
                  fontFamily: "var(--font-sans)",
                  fontWeight: 500,
                  border: "1px solid var(--border)",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--page-text)",
                  transition: "all 0.2s",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  textDecoration: "none",
                }}
              >
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                {t.hero_btn_resume}
              </a>
            </div>
          </div>
        </section>

        <div className={styles.bentoGrid}>
          <GitHubStatusCard
            language={lang}
            labels={{
              title: t.status_title,
              latestCommit: t.status_latest_commit,
              loading: t.status_loading,
              unavailable: t.status_unavailable,
              repository: t.status_repository,
            }}
          />

          <section id="skills" aria-labelledby="skills-title" style={{ ...CARD_SURFACE, borderRadius: "1rem", padding: "1.5rem", gridColumn: "span 3" }}>
            <h2 id="skills-title" style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", fontWeight: 700, letterSpacing: "0.1em", color: "#00f5ff", textTransform: "uppercase", marginBottom: "1.5rem" }}>
              {t.skills_title}
            </h2>
            <div className={styles.skillsGrid}>
              <div>
                <h4 style={{ fontSize: "0.875rem", fontWeight: 500, color: "var(--text-secondary)", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2v20"></path>
                    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                  </svg>
                  {t.skill_ai}
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {AI_SKILLS.map((s) => (
                    <SkillTag key={s} accent="purple">
                      {s}
                    </SkillTag>
                  ))}
                </div>
              </div>
              <div>
                <h4 style={{ fontSize: "0.875rem", fontWeight: 500, color: "var(--text-secondary)", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#00f5ff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="6" rx="2" ry="2"></rect>
                    <rect x="3" y="14" width="18" height="6" rx="2" ry="2"></rect>
                    <line x1="7" y1="7" x2="7.01" y2="7"></line>
                    <line x1="7" y1="17" x2="7.01" y2="17"></line>
                  </svg>
                  {t.skill_go}
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {GO_SKILLS.map((s) => (
                    <SkillTag key={s} accent="cyan">
                      {s}
                    </SkillTag>
                  ))}
                </div>
              </div>
              <div>
                <h4 style={{ fontSize: "0.875rem", fontWeight: 500, color: "var(--text-secondary)", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="16 18 22 12 16 6"></polyline>
                    <polyline points="8 6 2 12 8 18"></polyline>
                  </svg>
                  {t.skill_web}
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {WEB_SKILLS.map((s) => (
                    <SkillTag key={s} accent="blue">
                      {s}
                    </SkillTag>
                  ))}
                </div>
              </div>
              <div>
                <h4 style={{ fontSize: "0.875rem", fontWeight: 500, color: "var(--text-secondary)", marginBottom: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
                    <line x1="8" y1="21" x2="16" y2="21"></line>
                    <line x1="12" y1="17" x2="12" y2="21"></line>
                  </svg>
                  {t.skill_arch}
                </h4>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {ARCHITECTURE_SKILLS.map((s) => (
                    <SkillTag key={s} accent="blue">
                      {s}
                    </SkillTag>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section
            id="projects"
            className={styles.projectsSection}
            style={{
              ...CARD_SURFACE,
              gridColumn: "span 4",
            } as React.CSSProperties}
          >
            <div className={styles.projectsHeader}>
              <div>
                <p className={styles.sectionEyebrow}>{`// ${t.projects_eyebrow}`}</p>
                <h2 className={styles.projectsTitle}>{t.projects_title}</h2>
              </div>
              <p className={styles.projectsIntro}>{t.projects_intro}</p>
            </div>
            <div className={styles.projectGrid}>
              <ProjectCard
                index="01"
                name="Zeact"
                kind={t.zeact_kind}
                description={t.zeact_desc}
                status={t.project_status}
                tags={ZEACT_TAGS}
                accent="#00f5ff"
                variant="zeact"
                sourceHref="https://github.com/Jiupeidun/Zeact"
                sourceLabel={t.project_source}
                demoHref="https://jiupeidun.github.io/Zeact/"
                demoLabel={t.project_demo}
              />
              <ProjectCard
                index="02"
                name="Rivo"
                kind={t.rivo_kind}
                description={t.rivo_desc}
                status={t.project_status}
                tags={RIVO_TAGS}
                accent="#a855f7"
                variant="rivo"
                sourceHref="https://github.com/Jiupeidun/Rivo"
                sourceLabel={t.project_source}
                demoLabel={t.project_demo}
              />
              <ProjectCard
                index="03"
                name="Safeguard"
                kind={t.safeguard_kind}
                description={t.safeguard_desc}
                status={t.project_status}
                tags={SAFEGUARD_TAGS}
                accent="#22c55e"
                variant="safeguard"
                sourceHref="https://github.com/kertin9912/kertin9912.github.io/tree/main/safeguard-extension"
                sourceLabel={t.project_source}
                demoHref="/safeguard"
                demoLabel={t.project_demo}
              />
              <ProjectCard
                index="04"
                name="Rewind"
                kind={t.rewind_kind}
                description={t.rewind_desc}
                status={t.project_status}
                tags={REWIND_TAGS}
                accent="#f59e0b"
                variant="rewind"
                sourceHref="https://github.com/kertin9912/kertin9912.github.io/tree/main/rewind"
                sourceLabel={t.project_source}
                demoHref="/rewind"
                demoLabel={t.project_demo}
              />
            </div>
          </section>

          <section id="experience" aria-labelledby="experience-title" style={{ ...CARD_SURFACE, borderRadius: "1rem", padding: "1.5rem", gridColumn: "span 4" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
              <h2 id="experience-title" style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", fontWeight: 700, letterSpacing: "0.1em", color: "#3b82f6", textTransform: "uppercase" }}>
                {t.exp_title}
              </h2>
              <a
                className={styles.mutedLink}
                href={RESUME_HREF[lang]}
                style={{ fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.25rem", textDecoration: "none" }}
              >
                {t.exp_view_all}
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </a>
            </div>

            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div aria-hidden="true" style={{ position: "absolute", left: 5, top: 0, bottom: 0, width: 2, background: "linear-gradient(to bottom, transparent, rgba(255,255,255,0.1), transparent)" }}></div>

              <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "1.5rem", paddingLeft: "1.5rem" }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 4,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "1px solid #3b82f6",
                    background: "var(--page-bg)",
                    boxShadow: "0 0 10px rgba(59,130,246,0.8)",
                    flexShrink: 0,
                    zIndex: 1,
                  }}
                ></div>
                <div
                  style={{
                    flex: 1,
                    padding: "1rem",
                    borderRadius: "0.75rem",
                    border: "1px solid var(--border)",
                    background: "var(--surface-raised)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                    <h4 style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "0.875rem" }}>{t.exp_job0_title}</h4>
                    <span style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", color: "#3b82f6", background: "rgba(59,130,246,0.1)", padding: "0.125rem 0.375rem", borderRadius: "0.25rem" }}>{t.exp_job0_period}</span>
                  </div>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.5rem", fontFamily: "var(--font-mono)" }}>{t.exp_job0_org}</p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{t.exp_job0_desc}</p>
                </div>
              </div>

              <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "1.5rem", paddingLeft: "1.5rem" }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 4,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "1px solid #64748b",
                    background: "var(--page-bg)",
                    flexShrink: 0,
                    zIndex: 1,
                    transition: "border-color 0.2s",
                  }}
                ></div>
                <div
                  className={styles.experienceEntry}
                  style={{ flex: 1, padding: "1rem", borderRadius: "0.75rem", borderStyle: "solid", borderWidth: 1 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                    <h4 style={{ fontWeight: 700, color: "var(--text-secondary)", fontSize: "0.875rem" }}>{t.exp_job1_title}</h4>
                    <span style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>{t.exp_job1_period}</span>
                  </div>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.5rem", fontFamily: "var(--font-mono)" }}>{t.exp_job1_org}</p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{t.exp_job1_desc}</p>
                </div>
              </div>

              <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "1.5rem", paddingLeft: "1.5rem" }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 4,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "1px solid #64748b",
                    background: "var(--page-bg)",
                    flexShrink: 0,
                    zIndex: 1,
                    transition: "border-color 0.2s",
                  }}
                ></div>
                <div
                  className={styles.experienceEntry}
                  style={{ flex: 1, padding: "1rem", borderRadius: "0.75rem", borderStyle: "solid", borderWidth: 1 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                    <h4 style={{ fontWeight: 700, color: "var(--text-secondary)", fontSize: "0.875rem" }}>{t.exp_job3_title}</h4>
                    <span style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>{t.exp_job3_period}</span>
                  </div>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.5rem", fontFamily: "var(--font-mono)" }}>{t.exp_job3_org}</p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{t.exp_job3_desc}</p>
                </div>
              </div>

              <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "1.5rem", paddingLeft: "1.5rem" }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 4,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "1px solid #64748b",
                    background: "var(--page-bg)",
                    flexShrink: 0,
                    zIndex: 1,
                    transition: "border-color 0.2s",
                  }}
                ></div>
                <div
                  className={styles.experienceEntry}
                  style={{ flex: 1, padding: "1rem", borderRadius: "0.75rem", borderStyle: "solid", borderWidth: 1 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                    <h4 style={{ fontWeight: 700, color: "var(--text-secondary)", fontSize: "0.875rem" }}>{t.exp_job4_title}</h4>
                    <span style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>{t.exp_job4_period}</span>
                  </div>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.5rem", fontFamily: "var(--font-mono)" }}>{t.exp_job4_org}</p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{t.exp_job4_desc}</p>
                </div>
              </div>

              <div style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "1.5rem", paddingLeft: "1.5rem" }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 4,
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    border: "1px solid #64748b",
                    background: "var(--page-bg)",
                    flexShrink: 0,
                    zIndex: 1,
                    transition: "border-color 0.2s",
                  }}
                ></div>
                <div
                  className={styles.experienceEntry}
                  style={{ flex: 1, padding: "1rem", borderRadius: "0.75rem", borderStyle: "solid", borderWidth: 1 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.25rem" }}>
                    <h4 style={{ fontWeight: 700, color: "var(--text-secondary)", fontSize: "0.875rem" }}>{t.exp_job2_title}</h4>
                    <span style={{ fontSize: "0.625rem", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>{t.exp_job2_period}</span>
                  </div>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.5rem", fontFamily: "var(--font-mono)" }}>{t.exp_job2_org}</p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.6 }}>{t.exp_job2_desc}</p>
                </div>
              </div>
            </div>
          </section>

          <section
            id="interests"
            className={styles.interestsSection}
            style={{ ...CARD_SURFACE, gridColumn: "span 4" }}
          >
            <div className={styles.interestsHeader}>
              <div>
                <p className={styles.interestsEyebrow}>{`// ${t.interests_eyebrow}`}</p>
                <h2 className={styles.interestsTitle}>{t.interests_title}</h2>
              </div>
              <p className={styles.interestsIntro}>{t.interests_intro}</p>
            </div>
            <div className={styles.interestGrid}>
              <InterestCard
                variant="sports"
                eyebrow={t.sports_eyebrow}
                title={t.sports_title}
                description={t.sports_desc}
                tags={SPORTS_TAGS[lang]}
              />
              <InterestCard
                variant="markets"
                eyebrow={t.markets_eyebrow}
                title={t.markets_title}
                description={t.markets_desc}
                accountLabel={t.wechat_label}
                accountName={t.wechat_name}
                accountHint={t.wechat_hint}
                accountHref={FRING_WECHAT_ARTICLE_URL}
              />
            </div>
          </section>
        </div>
      </main>

      <footer
        id="contact"
        style={{
          borderTop: "1px solid var(--border)",
          background: "var(--footer-bg)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          padding: "2rem 0",
          zIndex: 10,
        }}
      >
        <div className={styles.footerInner}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            <span style={{ color: "#00f5ff" }}>sys</span>.admin © 2026
          </div>
          <div className={styles.footerMeta}>
            <span className={styles.agentFriendlyBadge}>
              <span aria-hidden="true">●</span>
              {t.agent_friendly_badge}
            </span>
            <a className={styles.footerEmail} href={`mailto:${CONTACT_EMAIL}`}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 6h16v12H4zM4 7l8 6 8-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{t.footer_email}</span>
              <strong>{CONTACT_EMAIL}</strong>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
