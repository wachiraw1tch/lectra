import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Sans_Thai } from "next/font/google";
import { LECTRA_THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const thai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai", "latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Lectra — Interactive AI Tutor for Lecture Slides",
  description:
    "Turn lecture PDF slides into an interactive, animated learning experience with deep explanations, worked examples, and active recall quizzes.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${LECTRA_THEME_STORAGE_KEY}');if(t==='midnight'||t==='paper'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      data-theme="paper"
      suppressHydrationWarning
      className={`${inter.variable} ${thai.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full w-full overflow-x-hidden">{children}</body>
    </html>
  );
}
