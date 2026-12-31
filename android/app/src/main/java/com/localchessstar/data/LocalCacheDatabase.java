package com.localchessstar.data;

import androidx.room.Dao;
import androidx.room.Database;
import androidx.room.Entity;
import androidx.room.Insert;
import androidx.room.OnConflictStrategy;
import androidx.room.PrimaryKey;
import androidx.room.Query;
import androidx.room.RoomDatabase;
import java.util.List;

@Database(entities = {LocalCacheDatabase.CachedMatch.class}, version = 1, exportSchema = true)
public abstract class LocalCacheDatabase extends RoomDatabase {

    public abstract MatchDao matchDao();

    @Entity(tableName = "cached_matches")
    public static class CachedMatch {
        @PrimaryKey
        public String matchId;
        public String opponentName;
        public String result;
        public int eloDelta;
        public String fen;
        public String pgn;
        public long timestampMs;
        public boolean syncedToFirestore;
    }

    @Dao
    public interface MatchDao {
        @Query("SELECT * FROM cached_matches ORDER BY timestampMs DESC LIMIT 50")
        List<CachedMatch> getRecentMatches();

        @Query("SELECT * FROM cached_matches WHERE syncedToFirestore = 0")
        List<CachedMatch> getPendingSync();

        @Insert(onConflict = OnConflictStrategy.REPLACE)
        void upsert(CachedMatch match);
    }
}
