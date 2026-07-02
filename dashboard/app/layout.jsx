import './globals.css';
import Providers from './providers';

export const metadata = {
  title: 'T-0 Dashboard',
  description: 'T-0 Bot Control Panel',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-discord-darkest text-white min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
