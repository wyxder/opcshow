document.getElementById('grant').addEventListener('submit', async (event) => {
  event.preventDefault()
  const status = document.getElementById('status')
  try {
    const token = location.pathname.split('/').pop()
    const response = await fetch('/api/files/share/' + encodeURIComponent(token) + '/grant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: new FormData(event.target).get('password') }) })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || '密码验证失败')
    location.assign(data.url)
  } catch (error) { status.textContent = error.message }
})
