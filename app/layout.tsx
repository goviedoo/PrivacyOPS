import { Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"] });

export const metadata = { title: "RAT · Privacy OPS" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={publicSans.className}>
      <body>{children}</body>
    </html>
  );
}
