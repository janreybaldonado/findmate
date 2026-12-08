import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "FindMate – Lost & Found Catalog and Claim Verification",
  description:
    "A web-based lost and found item catalog and claim verification system for the Student Affairs Office (OSAS), Carlos Hilado Memorial State University.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Navbar />
          <main className="main">
            <div className="container">{children}</div>
          </main>
          <footer className="no-print">
            <div className="container">
              <strong>FindMate</strong> — Web-Based Lost and Found Item Catalog and Claim Verification System for the Student
              Affairs Office · Carlos Hilado Memorial State University, Talisay City · Protects personal data in line with the
              Data Privacy Act of 2012 (RA 10173).
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
