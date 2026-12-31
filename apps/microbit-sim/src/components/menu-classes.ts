/** The look of a menu of the project screen, laid over that of the shared menus and popovers. */
export const kMenuClasses = "max-w-[calc(100vw-1rem)] rounded-[0.875rem] border-input p-1.5 shadow-xl";

/** The look of an entry of such a menu, 44 px high. */
export const kMenuItemClasses =
  "min-h-11 cursor-pointer gap-3 rounded-[0.5625rem] px-3.5 text-[0.9375rem] font-medium [&_svg]:size-4.5";

/** The line between two groups of entries. */
export const kMenuSeparatorClasses = "mx-0 my-1.5 bg-border";

/** The look of an entry that deletes something. */
export const kMenuDestructiveItemClasses = `${kMenuItemClasses} text-destructive-ink focus:text-destructive-ink data-highlighted:text-destructive-ink`;
