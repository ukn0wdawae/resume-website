// src/components/TagSwitcher.jsx
import { useState, useEffect } from 'react'

export default function TagSwitcher({ academicTags, blogTags, isOpenStore }) {
  const [isOpen, setIsOpen] = useState(isOpenStore.get())

  useEffect(() => {
    const unsubscribe = isOpenStore.subscribe(setIsOpen)
    return () => unsubscribe()
  }, [isOpenStore])

  const handleSwitch = () => {
    isOpenStore.set(!isOpen)
  }

  return (
    <div>
      {/* Switch Toggle */}
      <div className="flex justify-center">
        <label className="inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            value=""
            className="peer sr-only"
            checked={isOpen}
            onChange={handleSwitch}
          />
          <span className="ml-0 mr-3 text-sm font-medium text-gray-900 dark:text-gray-300">
            Academics
          </span>
          <div className="peer relative h-6 w-11 rounded-full bg-blue-800 after:absolute after:start-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-red-800 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-white rtl:peer-checked:after:-translate-x-full dark:border-gray-600 dark:peer-focus:ring-black"></div>
          <span className="mr-5 ms-3 text-sm font-medium text-gray-900 dark:text-gray-300">
            Projects
          </span>
        </label>
      </div>

      {/* Tags Display */}
      <div className="mt-4 flex flex-wrap gap-4">
        {isOpen
          ? blogTags.map((tag) => (
              <span key={tag} className="badge-secondary">
                {tag}
              </span>
            ))
          : academicTags.map((tag) => (
              <span key={tag} className="badge-academic">
                {tag}
              </span>
            ))}
      </div>
    </div>
  )
}
