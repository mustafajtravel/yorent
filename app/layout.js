import './globals.css';

export const metadata = {
  title: 'YoRent Manager',
  description: 'Menaxhimi i flotës dhe rezervimeve të makinave me qira.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="sq">
      <body>{children}</body>
    </html>
  );
}
