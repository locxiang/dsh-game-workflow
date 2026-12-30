/** Shared React runtime for client modules (React comes from the DSH module table). */

import React from 'react'

export { React }
export const { useState, useEffect, useRef, useMemo, useCallback } = React
/** Typed loosely at the React boundary; domain values flowing into props stay typed by the contract. */
export const h: (...args: any[]) => any = (...args: any[]) => (React.createElement as (...a: any[]) => any)(...args)
