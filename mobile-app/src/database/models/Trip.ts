import { Model } from '@nozbe/watermelondb'
import { field, text, date, boolean, readonly, json } from '@nozbe/watermelondb/decorators'

export default class Trip extends Model {
  static table = 'trips'

  @text('trip_id') tripId!: string
  @text('title') title!: string
  @text('destination') destination!: string
  @text('start_date') startDate?: string
  @text('end_date') endDate?: string
  @boolean('is_active') isActive!: boolean
  @text('budget') budget?: string
  @json('raw_data', (raw: any) => raw) rawData?: any
  
  @readonly @date('created_at') createdAt!: number
  @readonly @date('updated_at') updatedAt!: number
}
