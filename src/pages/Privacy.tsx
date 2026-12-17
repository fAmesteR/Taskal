import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

// Describes the launch build. Update it when the app starts sending anything new
// anywhere (leagues, study rooms, App Check / reCAPTCHA, analytics).
const SECTIONS: { title: string; body: string }[] = [
  {
    title: "What stays in your browser",
    body: "Your plan, notes, focus history, streak, name, avatar and settings are saved in this browser only. They are not sent to us. They don't follow you to another device, and clearing this browser's data removes them for good.",
  },
  {
    title: "What Google handles",
    body: "Sign-in runs on Firebase Authentication, from Google. It holds your email address and a scrambled form of your password, and may log your IP address and device details to stop abuse. If you continue with Google, there is no password here, and Google also passes Firebase your name and profile picture, which Taskal does not use. The app is served by Firebase Hosting, which logs IP addresses, and its fonts load from Google Fonts.",
  },
  {
    title: "What we don't do",
    body: "No ads, no analytics, no tracking, and nothing is sold or shared.",
  },
  {
    title: "Deleting your account",
    body: "Settings, then Delete account, removes your sign-in account and the data in that browser. Data saved in another browser stays there until you clear it.",
  },
];

const Privacy = () => (
  <div className="min-h-screen">
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 py-6">
      <header className="flex flex-col items-start gap-2">
        <Link to="/" className="-ml-1 inline-flex h-11 items-center gap-1 text-sm font-bold text-secondary-foreground">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Back to Taskal
        </Link>
        <h1 className="font-num text-[44px] leading-none">Privacy</h1>
        <p className="text-[13px] text-muted-foreground">Last updated 29 November 2026</p>
      </header>

      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-1.5">
          <h2 className="text-lg font-bold">{s.title}</h2>
          <p className="text-[15px] leading-relaxed text-foreground/85">{s.body}</p>
        </section>
      ))}

      <section className="flex flex-col gap-1.5">
        <h2 className="text-lg font-bold">Contact</h2>
        <p className="text-[15px] leading-relaxed text-foreground/85">
          Taskal is run by Aditya Rhayakar. Questions, or want your account deleted? Email{" "}
          <a href="mailto:taskal.ask@gmail.com" className="font-semibold text-secondary-foreground underline underline-offset-2">
            taskal.ask@gmail.com
          </a>
          .
        </p>
      </section>

      <a
        href="https://firebase.google.com/support/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[15px] font-semibold text-secondary-foreground underline underline-offset-2"
      >
        Google's privacy notes for Firebase
      </a>
    </main>
  </div>
);

export default Privacy;
