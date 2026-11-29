import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from "next/font/google";
import { ForgetOnSignOut } from "@/components/shell";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

// Atkinson Hyperlegible: drawn for low-vision readers, so 0/O, 1/l/I and 5/S stay distinct
// on patient codes, IDs and times read at a busy counter.
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"] });
const atkinsonMono = Atkinson_Hyperlegible_Mono({ variable: "--font-atkinson-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Nimmi",
  description: "Where's my result? Lab test tracking for hospital staff and patients.",
};

// Runs before paint so the theme and sidebar width never flash. Light is the default; "system" must be chosen. Storage may be blocked: try/catch.
const prePaint = `try{var d=document.documentElement,t=localStorage.getItem('nimmi.theme');if(t==='system')delete d.dataset.theme;else d.dataset.theme=t==='dark'?'dark':'light';var s=localStorage.getItem('nimmi.sidebar');d.dataset.sidebar=s==='collapsed'||s==='expanded'?s:innerWidth<1024?'collapsed':'expanded'}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning className={`${atkinson.variable} ${atkinsonMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prePaint }} />
      </head>
      <body className="flex min-h-full flex-col">
        <ClerkProvider>
          <ForgetOnSignOut />
          <ToastProvider>{children}</ToastProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
