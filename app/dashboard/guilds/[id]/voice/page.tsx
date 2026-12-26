"use client"

import { useParams } from "next/navigation"
import { DraftGate } from "@/components/dashboard/draft-gate"
import { DynamicRoomSection } from "@/components/dashboard/dynamic-room-section"
import { LobbySection } from "@/components/dashboard/lobby-section"
import { SectionGuard } from "@/components/dashboard/section-guard"

export default function VoicePage() {
  const { id } = useParams<{ id: string }>()
  return (
    <SectionGuard section="dynamic_voice">
      <div className="space-y-14 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
        <DraftGate guildId={id}>
          <LobbySection guildId={id} />
        </DraftGate>
        <DynamicRoomSection guildId={id} />
      </div>
    </SectionGuard>
  )
}
