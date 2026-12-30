import { Inter, Space_Grotesk } from "next/font/google";
import {brandMarkPath} from "./brand-mark";
import "./styles.css";
import "./finance.css";
import "./polish.css";
import "./workspace.css";
import "./sixpence.css";
import "./money-river.css";
import "../components/ui/dotted-dialog.css";
import "./pulse-theme.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata = {
  icons: { icon: {url: brandMarkPath, type: "image/png", sizes: "256x256"} },
  title: "BachatCopilot",
  description: "Track your monthly budget, check quotes and split expenses in rupees.",
};

export const viewport = {
  viewportFit: "cover",
  themeColor: "#f4f2ec",
};

export default function RootLayout({ children }) {
  return <html lang="en-IN" className={`${inter.variable} ${spaceGrotesk.variable}`}><body>{children}</body></html>;
}
