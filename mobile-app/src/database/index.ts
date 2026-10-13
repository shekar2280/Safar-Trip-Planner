import { Database } from '@nozbe/watermelondb'
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite'

import { schema } from './schema'
import Trip from './models/Trip'
import Place from './models/Place'

const adapter = new SQLiteAdapter({
  schema,
  // (You might want to set up migrations later)
  jsi: true, // Use JSI for faster performance
  onSetUpError: error => {
    // Database failed to load -- offer the user to reload the app or log out
    console.error("WatermelonDB setup error:", error);
  }
})

export const database = new Database({
  adapter,
  modelClasses: [
    Trip,
    Place,
  ],
})
