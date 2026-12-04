export const metadata = {
  title: 'SHUFFLE',
  description: 'Shuffle simulator',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pl">
      <body style={{ margin: 0, background: '#0a0a0b', color: '#e8e8ea', fontFamily: 'system-ui,sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
