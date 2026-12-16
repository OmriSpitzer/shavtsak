import { SectionBackground } from './'

// Section Title component
const SectionTitle = ({ title, subtitle }: { title: string, subtitle?: string }) => {
  return (
    <SectionBackground center={true} dense={true}>
      {/* Main Title */}
      <h3 className="text-xs font-medium text-emerald-600">
        {title}
      </h3>

      {/* Subtitle */}
      {subtitle && (
        <h1 className="text-2xl font-bold tracking-tight text-emerald-950">
          {subtitle}
        </h1>
      )}
    </SectionBackground>
  )
}

export default SectionTitle
