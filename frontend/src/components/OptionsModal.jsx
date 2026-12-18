import { useState } from 'react'
import { Button, Choice, Modal } from './ui'
import { peso, sizeChoices, sweetnessChoices, temperatureChoices, unitPrice } from '../lib/format'

function Group({ label, children }) {
  return (
    <div>
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

export default function OptionsModal({ product, onConfirm, onClose }) {
  const sizes = sizeChoices(product)
  const temps = temperatureChoices(product)
  const sweets = sweetnessChoices(product)

  const [size, setSize] = useState(sizes[0]?.name)
  const [temp, setTemp] = useState(temps[0])
  const [sweet, setSweet] = useState(sweets.includes('100%') ? '100%' : sweets[0])
  const [qty, setQty] = useState(1)

  // The backend splits this string on "•" and reads Hot / Iced to pick the price.
  const options = [temp, sweet && (/^\d+%$/.test(sweet) ? `${sweet} sweet` : sweet)]
    .filter(Boolean)
    .join(' • ')
  const price = unitPrice(product, size, options)

  return (
    <Modal title={product.name} onClose={onClose}>
      <div className="space-y-4">
        {sizes.length > 0 && (
          <Group label="Size">
            {sizes.map((s) => (
              <Choice key={s.name} active={size === s.name} onClick={() => setSize(s.name)}>
                <span className="capitalize">{s.name.toLowerCase()}</span>
              </Choice>
            ))}
          </Group>
        )}
        {temps.length > 0 && (
          <Group label="Temperature">
            {temps.map((t) => (
              <Choice key={t} active={temp === t} onClick={() => setTemp(t)}>
                {t}
              </Choice>
            ))}
          </Group>
        )}
        {sweets.length > 0 && (
          <Group label="Sweetness">
            {sweets.map((s) => (
              <Choice key={s} active={sweet === s} onClick={() => setSweet(s)}>
                {s}
              </Choice>
            ))}
          </Group>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={() => setQty((q) => Math.max(1, q - 1))}>
              −
            </Button>
            <span className="w-6 text-center font-bold">{qty}</span>
            <Button variant="ghost" onClick={() => setQty((q) => q + 1)}>
              +
            </Button>
          </div>
          <div className="text-lg font-extrabold text-maroon-700">{peso(price * qty)}</div>
        </div>

        <Button
          className="w-full"
          onClick={() => onConfirm({ size, options: options || undefined, quantity: qty })}
        >
          Add to order
        </Button>
      </div>
    </Modal>
  )
}
