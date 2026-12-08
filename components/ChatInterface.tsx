// cuRaven: a live chat application.
// Copyright (C) 2026 Davis Stanko (https://davisstanko.com)
// License: GPL-3.0-only (see LICENSE.md).
"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/utils/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { censorProfanity } from "@/lib/profanity";
import { stringToColor } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Send, Loader2, Lock, Pencil, Ban } from "lucide-react";

import { toast } from "sonner";

type Message = {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  profiles: {
    username: string;
  } | null;
  author_name?: string;
  is_system_message?: boolean;
};

export function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const {
    user,
    username,
    profileLoading,
    openNameSetup,
    blockedUserIds,
    blockUser,
  } = useAuth();
  const supabase = createClient();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Initial fetch
    const fetchMessages = async () => {
      const { data, error } = await supabase
        .from("messages")
        .select("*, profiles(username)")
        .order("created_at", { ascending: true });

      if (error) {
        toast.error("Failed to load messages");
      } else {
        setMessages(data as unknown as Message[]); // Type assertion due to join
      }
    };

    fetchMessages();

    // Realtime subscription
    const channel = supabase
      .channel("public:messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async (payload) => {
          // Fetch the new message with profile data
          const { data, error } = await supabase
            .from("messages")
            .select("*, profiles(username)")
            .eq("id", payload.new.id)
            .single();

          if (!error && data) {
            setMessages((prev) => [...prev, data as unknown as Message]);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  useEffect(() => {
    if (scrollRef.current) {
      const scrollContainer = scrollRef.current.querySelector(
        "[data-radix-scroll-area-viewport]",
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user) return;

    if (!username) {
      openNameSetup();
      toast.error("Set a display name before sending messages");
      return;
    }

    const filteredContent = censorProfanity(newMessage);

    setIsSending(true);
    const { error } = await supabase.from("messages").insert({
      content: filteredContent,
      user_id: user.id,
      author_name: username,
    });

    if (error) {
      toast.error("Failed to send message");
    } else {
      setNewMessage("");
    }
    setIsSending(false);
  };

  const handleBlockUser = async (
    targetUserId: string,
    targetUsername: string | null,
    displayName: string,
  ) => {
    setOpenPopoverId(null);
    const ok = await blockUser(targetUserId, targetUsername);
    if (ok) {
      toast.success(`Blocked ${displayName}`);
    } else {
      toast.error("Failed to block user");
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
      <ScrollArea ref={scrollRef} className="min-h-0 flex-1 w-full">
        <div className="flex flex-col px-2 py-2 font-mono tracking-tight gap-1">
          {messages.map((msg) => {
            const isBlocked = Boolean(
              user &&
                msg.user_id &&
                msg.user_id !== user.id &&
                blockedUserIds.has(msg.user_id),
            );

            if (isBlocked) {
              return (
                <div
                  key={msg.id}
                  className="truncate rounded-sm px-2 py-0.5 font-mono text-sm leading-relaxed italic text-white/40 select-none"
                >
                  Message from a blocked user
                </div>
              );
            }

            const displayName =
              msg.author_name || msg.profiles?.username || "Unknown";
            const profileUsername =
              msg.profiles?.username || msg.author_name || null;
            const canBlockAuthor = Boolean(
              user &&
                !msg.is_system_message &&
                msg.user_id &&
                msg.user_id !== user.id,
            );

            return (
              <div
                key={msg.id}
                className={`rounded-sm px-2 py-0.5 text-base leading-relaxed font-mono hover:bg-white/5 break-words ${
                  msg.is_system_message ? "text-white/40 italic" : ""
                }`}
              >
                {!msg.is_system_message &&
                  (canBlockAuthor ? (
                    <Popover
                      open={openPopoverId === msg.id}
                      onOpenChange={(open) =>
                        setOpenPopoverId(open ? msg.id : null)
                      }
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="mr-2 cursor-pointer font-bold hover:underline focus:outline-none"
                          style={{ color: stringToColor(displayName) }}
                        >
                          {displayName}:
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        sideOffset={4}
                        className="w-44 border-white/10 bg-zinc-900/95 p-1.5 backdrop-blur-xl"
                      >
                        <p
                          className="truncate px-2 py-1 text-xs font-semibold"
                          style={{ color: stringToColor(displayName) }}
                        >
                          {displayName}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleBlockUser(
                              msg.user_id,
                              profileUsername,
                              displayName,
                            )
                          }
                          className="mt-0.5 flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-400/10"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Block
                        </button>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <span
                      className="font-bold mr-2"
                      style={{ color: stringToColor(displayName) }}
                    >
                      {displayName}:
                    </span>
                  ))}
                <span className={msg.is_system_message ? "" : "text-white/90"}>
                  {msg.content}
                </span>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <div className="w-full border-t border-white/10 bg-black/20 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        {!user ? (
          <div className="flex h-9 select-none items-center gap-2 text-sm text-zinc-400">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Sign in to join the conversation</span>
          </div>
        ) : profileLoading ? (
          <div className="flex h-9 select-none items-center gap-2 text-sm text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span>Loading profile...</span>
          </div>
        ) : !username ? (
          <button
            type="button"
            onClick={openNameSetup}
            className="flex h-9 w-full cursor-pointer select-none items-center gap-2 text-left text-sm text-zinc-400 transition-colors hover:text-zinc-200"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>Set a display name to start chatting</span>
          </button>
        ) : (
          <form
            onSubmit={handleSendMessage}
            className="flex h-9 items-center gap-2"
          >
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Send a message…"
              disabled={isSending}
              maxLength={280}
              className="h-9 flex-1 rounded-sm border-white/15 bg-transparent text-zinc-100 placeholder:text-zinc-400 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isSending || !newMessage.trim()}
              className="h-9 w-9 shrink-0 rounded-sm bg-zinc-700 text-zinc-100 hover:bg-zinc-600"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
