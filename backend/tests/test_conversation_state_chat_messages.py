import unittest

from models.conversation_state import ConversationState


class ConversationStateChatMessageTests(unittest.TestCase):
    def test_chat_messages_round_trip_through_json_state(self):
        state = ConversationState(
            conversation_id="conversation-id",
            chat_messages=[
                {"role": "user", "text": "Find research on aspirin."},
                {
                    "role": "assistant",
                    "text": "Here is the research summary.",
                    "sources": [
                        {
                            "title": "Aspirin study",
                            "url": "https://example.test/aspirin",
                        }
                    ],
                },
            ],
        )

        restored_state = ConversationState.model_validate(
            state.model_dump(mode="json")
        )

        self.assertEqual(
            [message.model_dump() for message in restored_state.chat_messages],
            [
                {
                    "role": "user",
                    "text": "Find research on aspirin.",
                    "sources": [],
                },
                {
                    "role": "assistant",
                    "text": "Here is the research summary.",
                    "sources": [
                        {
                            "title": "Aspirin study",
                            "url": "https://example.test/aspirin",
                        }
                    ],
                },
            ],
        )

    def test_existing_sessions_default_to_an_empty_chat_history(self):
        state = ConversationState.model_validate(
            {"conversation_id": "conversation-id"}
        )

        self.assertEqual(state.chat_messages, [])
        self.assertEqual(state.literature_messages, [])
        self.assertEqual(state.indexed_chunk_count, 0)
        self.assertIsNone(state.literature_acquisition_topic)
        self.assertEqual(state.literature_papers_added, 0)
        self.assertEqual(state.literature_chunks_added, 0)
        self.assertEqual(state.literature_duplicates_filtered, 0)

    def test_indexed_chunk_count_round_trips_with_conversation_state(self):
        state = ConversationState(
            conversation_id="conversation-id",
            indexed_chunk_count=17,
        )

        restored_state = ConversationState.model_validate(
            state.model_dump(mode="json")
        )

        self.assertEqual(restored_state.indexed_chunk_count, 17)

    def test_literature_acquisition_summary_round_trips_with_session(self):
        state = ConversationState(
            conversation_id="conversation-id",
            literature_acquisition_topic="cancer treatment",
            literature_papers_added=8,
            literature_chunks_added=17,
            literature_duplicates_filtered=2,
        )

        restored_state = ConversationState.model_validate(
            state.model_dump(mode="json")
        )

        self.assertEqual(
            restored_state.literature_acquisition_topic,
            "cancer treatment",
        )
        self.assertEqual(restored_state.literature_papers_added, 8)
        self.assertEqual(restored_state.literature_chunks_added, 17)
        self.assertEqual(restored_state.literature_duplicates_filtered, 2)

    def test_title_remains_the_first_non_empty_chat_message(self):
        state = ConversationState(conversation_id="conversation-id")

        state.set_title_from_first_message("  First literature question  ")
        state.set_title_from_first_message("Later agent message")

        self.assertEqual(state.title, "First literature question")

    def test_analysis_title_contains_the_queued_compounds(self):
        state = ConversationState(conversation_id="conversation-id")

        state.set_title_from_analysis([" Aspirin ", "Ibuprofen", ""])

        self.assertEqual(state.title, "Analyze Aspirin, Ibuprofen")

    def test_similarity_title_uses_the_query_compound(self):
        state = ConversationState(conversation_id="conversation-id")

        state.set_title_from_similarity(" Aspirin ")

        self.assertEqual(state.title, "Aspirin Similarity Analysis")

    def test_literature_acquisition_title_uses_the_fetched_topic(self):
        state = ConversationState(conversation_id="conversation-id")

        state.set_title_from_literature_acquisition("  cancer treatment  ")

        self.assertEqual(
            state.title,
            'Fetched literature on the topic "cancer treatment"',
        )

    def test_analysis_or_similarity_never_overwrites_an_existing_title(self):
        state = ConversationState(conversation_id="conversation-id")
        state.set_title_from_first_message("First chat question")

        state.set_title_from_analysis(["Aspirin", "Ibuprofen"])
        state.set_title_from_similarity("Paracetamol")
        state.set_title_from_literature_acquisition("Cancer treatment")

        self.assertEqual(state.title, "First chat question")


if __name__ == "__main__":
    unittest.main()
