import { useState } from "react"

const InputField = (
    { label, id, onChange, disabled }: 
    { label: string, id: string, onChange: (value: string) => void, disabled: boolean }
) => {
    const [value, setValue] = useState('')

    return (
        <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900" htmlFor="identifier">
        {label}
        <input
          id={id}
          name={id}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            onChange(e.target.value)
          }}
          dir="ltr"
          inputMode="numeric"
          className="rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-right text-base text-emerald-950 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
          disabled={disabled}
        />
      </label>
    )
}

export default InputField