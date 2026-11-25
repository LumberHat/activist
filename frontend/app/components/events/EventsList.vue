<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<template>
  <!-- TODO: add aria-label -->
  <ul
    ref="list"
    @keydown.ctrl.end.prevent="focusOutside('after')"
    @keydown.ctrl.home.prevent="focusOutside('before')"
    :aria-busy="busy"
    role="feed"
  >
    <li
      v-for="(event, index) in events ?? []"
      :key="event.id"
      class="space-y-6 pb-6 pt-3 md:pt-4"
    >
      <article
        :ref="(element) => (cards[index] = element as HTMLElement | null)"
        @keydown.page-down.prevent="focusCard(index + 1)"
        @keydown.page-up.prevent="focusCard(index - 1)"
        :aria-label="event.name"
        :aria-posinset="index + 1"
        :aria-setsize="events?.length || 0"
        tabindex="0"
      >
        <CardSearchResultEntityEvent :event="event" :isPrivate="false" />
      </article>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useGetFocusableElements } from "~/composables/useGetFocusableElements";

defineProps<{
  events?: CommunityEvent[];
  busy?: boolean;
}>();

const { getFocusableElements } = useGetFocusableElements();

const cards = ref<(HTMLElement | null)[]>([]);
const list = ref<HTMLElement | null>(null);

const focusCard = (index: number) => {
  const card = cards.value[index];
  if (!card) return;
  card.focus();
  card.scrollIntoView({ block: "center" });
};

const focusOutside = (direction: "after" | "before") => {
  const feed = list.value;
  if (!feed) return;
  const focusableElements = getFocusableElements().filter(
    (element) =>
      !feed.contains(element) &&
      (direction === "after"
        ? feed.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING
        : feed.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_PRECEDING)
  );

  const target =
    direction === "after" ? focusableElements[0] : focusableElements.at(-1);
  target?.focus();
};
</script>
