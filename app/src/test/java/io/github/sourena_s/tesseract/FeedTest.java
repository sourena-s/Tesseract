package io.github.sourena_s.tesseract;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * The Public library's check: what an HTTP 429 from OpenAlex means, which searches are sent one at a time, and when
 * the day's allowance renews.
 */
public class FeedTest {

    @Test
    public void theAllowanceUsedUpIsNotTooFast() {
        assertTrue(Feed.budgetGone("{\"reason\":\"daily_budget\"}"));
        assertTrue(Feed.budgetGone("{\"error\":\"not_enough_credits\"}"));
        assertFalse(Feed.budgetGone("{\"reason\":\"broad_boolean_query\",\"perSecondLimit\":1}"));
        assertFalse(Feed.budgetGone("{\"reason\":\"requests_per_second\",\"perSecondLimit\":10}"));
        assertFalse(Feed.budgetGone("Rate limit exceeded"));
        assertFalse(Feed.budgetGone(""));
        assertFalse(Feed.budgetGone(null));
    }

    @Test
    public void operatorsOfASearch() {
        assertEquals(6, Feed.operators("(\"a\" OR \"b\" OR \"c\") AND (\"d\" OR \"e\") AND NOT \"f\""));
        assertEquals(0, Feed.operators("\"tau\""));
        assertEquals(1, Feed.operators("\"ANDROID\" OR \"NOTHING\""));
    }

    @Test
    public void theAllowanceRenewsAtMidnightUtc() {
        long day = 24L * 3600 * 1000;
        long midnight = 20800L * day;
        assertEquals(midnight + day + 60000L, Feed.allowanceRenews(midnight + 5L * 3600 * 1000));
        assertEquals(midnight + day + 60000L, Feed.allowanceRenews(midnight));
        assertEquals(midnight + day + 60000L, Feed.allowanceRenews(midnight + day - 1));
    }
}
