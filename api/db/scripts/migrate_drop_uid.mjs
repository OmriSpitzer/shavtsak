import mongoose from 'mongoose'
import CONFIG from '../../config.js'

if (!CONFIG.mongodbUri) throw new Error('MONGODB_URI is not set')
await mongoose.connect(CONFIG.mongodbUri)
const users = mongoose.connection.collection('users')
const assignments = mongoose.connection.collection('assignments')

const people = await users.find({}).toArray()
let remapped = 0
for (const person of people) {
  if (typeof person.u_id !== 'string' || person.u_id === '' || person.u_id === person.name) continue
  const result = await assignments.updateMany(
    { memberId: person.u_id },
    { $set: { memberId: person.name } },
  )
  remapped += result.modifiedCount
}

try {
  await users.dropIndex('u_id_1')
} catch {
  // old unique index may already be gone
}

const unset = await users.updateMany({}, { $unset: { u_id: '' } })
await users.createIndex({ name: 1 }, { unique: true })

console.log(JSON.stringify({
  db: mongoose.connection.name,
  users: people.length,
  remappedAssignments: remapped,
  unsetUId: unset.modifiedCount,
}))
await mongoose.disconnect()
