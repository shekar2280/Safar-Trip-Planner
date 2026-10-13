import { appSchema, tableSchema } from '@nozbe/watermelondb'

export const schema = appSchema({
  version: 1,
  tables: [
    tableSchema({
      name: 'trips',
      columns: [
        { name: 'trip_id', type: 'string', isIndexed: true },
        { name: 'title', type: 'string' },
        { name: 'destination', type: 'string' },
        { name: 'start_date', type: 'string', isOptional: true },
        { name: 'end_date', type: 'string', isOptional: true },
        { name: 'is_active', type: 'boolean' },
        { name: 'budget', type: 'string', isOptional: true },
        { name: 'raw_data', type: 'string', isOptional: true }, // Store the full JSON here for simplicity
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ]
    }),
    tableSchema({
      name: 'places',
      columns: [
        { name: 'place_id', type: 'string', isIndexed: true },
        { name: 'trip_id', type: 'string', isIndexed: true }, // relation to trips
        { name: 'name', type: 'string' },
        { name: 'description', type: 'string', isOptional: true },
        { name: 'latitude', type: 'number', isOptional: true },
        { name: 'longitude', type: 'number', isOptional: true },
        { name: 'category', type: 'string', isOptional: true },
        { name: 'raw_data', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ]
    })
  ]
})
