import "./globals.css"

export const metadata = {
  title: "PickMe — Hackathon Lister",
  description: "Codeforces-inspired hackathon tracker. Find AI, IoT, embedded & open hackathons. Register and track your applications.",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full flex flex-col antialiased selection:bg-cf-accent selection:text-black">
        {children}
      </body>
    </html>
  )
}
