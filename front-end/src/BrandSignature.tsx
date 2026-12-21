import './brand.css'

type Props = { className?: string }

export default function BrandSignature({ className = '' }: Props) {
  return <span className={`brand-signature ${className}`}>
    <img className="brand-signature-symbol" src="/brand-symbol.svg" alt="" aria-hidden="true" />
    <img className="brand-signature-wordmark" src="/brand-wordmark.svg" alt="Fogo & Paixão — Plataforma de encontros exclusivos" />
  </span>
}
