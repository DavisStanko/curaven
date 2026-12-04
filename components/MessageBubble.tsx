// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
'use client'

import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { motion } from 'framer-motion'

type MessageBubbleProps = {
  content: string
  isOwnMessage: boolean
  username?: string
  timestamp: string
}

export function MessageBubble({ content, isOwnMessage, username, timestamp }: MessageBubbleProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={cn(
        "flex w-full mb-2",
        isOwnMessage ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "max-w-[80%] px-4 py-2 text-sm shadow-sm relative group",
          isOwnMessage
            ? "bg-emerald-600 text-white rounded-2xl rounded-tr-sm"
            : "bg-white/10 text-white rounded-2xl rounded-tl-sm backdrop-blur-md border border-white/5"
        )}
      >
        {!isOwnMessage && (
            <div className="flex items-baseline mb-1 gap-2 justify-between sm:justify-start">
                <span className="text-xs font-bold text-white/80 tracking-tight">{username}</span>
                <span className="text-[10px] text-white/40 sm:order-none">{format(new Date(timestamp), 'h:mm a')}</span>
            </div>
        )}
        
        <p className="text-[15px] break-words leading-6 font-normal tracking-wide text-white/90">
            {content}
        </p>

        {isOwnMessage && (
             <div className="text-[10px] text-white/50 text-right mt-1 select-none">
                {format(new Date(timestamp), 'h:mm a')}
             </div>
        )}
      </div>
    </motion.div>
  )
}
