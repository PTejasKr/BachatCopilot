import "./styles.css";
import "./finance.css";
import "./polish.css";
import "./workspace.css";
import "./sixpence.css";
import "./money-river.css";
import "./grok-dock.css";
import "../components/ui/dotted-dialog.css";
import PwaRegister from "./pwa-register";

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#121411",
};

export const metadata = {
  title: "BachatCopilot",
  description: "Track your monthly budget, check quotes and split expenses in rupees.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BachatCopilot",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }) {
  return <html lang="en-IN"><body>{children}<PwaRegister /></body></html>;
}
