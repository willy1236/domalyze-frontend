"use client"

import { useParams } from "next/navigation"
import { DraftGate } from "@/components/dashboard/draft-gate"
import { SectionGuard } from "@/components/dashboard/section-guard"
import { TicketLobbyManager } from "@/components/dashboard/ticket-lobby-manager"

export default function TicketsPage() {
  const { id } = useParams<{ id: string }>()
  return (
    <SectionGuard section="tickets">
      <div className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
        <DraftGate guildId={id}>
          <TicketLobbyManager guildId={id} />
        </DraftGate>
      </div>
    </SectionGuard>
  )
}
