const express = require('express')
const crypto = require('crypto')

const app = express()
const PORT = process.env.PORT || 3000

// capture raw body so the HMAC matches Todoist's signature exactly
app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf } }))

function verifyTodoist(req) {
  const sig = req.headers['x-todoist-hmac-sha256'] || ''
  const expected = crypto
    .createHmac('sha256', process.env.TODOIST_CLIENT_SECRET)
    .update(req.rawBody)
    .digest('base64')
  const a = Buffer.from(sig), b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

app.post('/webhook', async (req, res) => {
  if (!verifyTodoist(req)) return res.sendStatus(401)
  res.status(200).send('ok') // ack first; Todoist retries on timeout/non-200

  const event = req.body
  if (event.event_name !== 'item:added') return

  const task = event.event_data
  const target = process.env.TARGET_PROJECT_ID
  const isHighPriority = task.labels && task.labels.includes('HighPriority')
  if (task.project_id !== target && !isHighPriority) return

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,    // Resend-verified sender
        to: process.env.NOTIFY_EMAIL,   // your Apple ID inbox
        subject: `HighPriority: ${task.content}`,
        text: task.content
      })
    })
  } catch (err) {
    console.error('email failed:', err)
  }
})

app.listen(PORT)