/**
 * What a calculator's answer could not see, shown between the result and the
 * button that saves it.
 *
 * From the conversion audit (10, 11.2, 13): the result and the ask sat next to
 * each other with nothing saying why the app would add anything, so the
 * button read as "sign up to see the same number again". Naming what the
 * answer left out (from the person's own inputs, never a generic list) is the
 * reason to save it. Keep each item to something the tool really did not ask
 * for: an item the person typed in would make the box wrong.
 */
export function ToolBlindSpots({
  used,
  items,
  consequence,
}: {
  /** What the answer was built from, e.g. "your salary and city". */
  used: string
  /** Two or three things it did not ask about, lower case. */
  items: string[]
  /** One sentence on why those matter for this result. */
  consequence: string
}) {
  return (
    <div className="rounded-2xl border border-[#3F6B42]/25 bg-white px-5 py-4 text-left">
      <p className="text-sm font-semibold text-[#111827]">
        This answer used only {used}. It can&rsquo;t see:
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-gray-700">{consequence}</p>
    </div>
  )
}
