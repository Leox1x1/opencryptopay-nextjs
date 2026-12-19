import './styles.css'
import type { ReactNode } from 'react'
export const metadata = { title:'OpenCryptoPay · Checkout lab', robots: { index:false } }
export default function Layout({children}:{children:ReactNode}) {
  return <html lang="en"><body>{children}</body></html>
}
