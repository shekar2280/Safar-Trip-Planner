import { Model } from '@nozbe/watermelondb'
import { field, text, date, relation, readonly, json } from '@nozbe/watermelondb/decorators'

export default class Place extends Model {
  static table = 'places'

  @text('place_id') placeId!: string
  @text('trip_id') tripId!: string
  @text('name') name!: string
  @text('description') description?: string
  @field('latitude') latitude?: number
  @field('longitude') longitude?: number
  @text('category') category?: string
  @json('raw_data', (raw: any) => raw) rawData?: any
  
  @readonly @date('created_at') createdAt!: number
  @readonly @date('updated_at') updatedAt!: number
}
