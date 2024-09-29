// src/store.js
import { atom } from 'nanostores'

// Create an atom to track the state of the switch (checked/unchecked)
export const isOpen = atom(false)
